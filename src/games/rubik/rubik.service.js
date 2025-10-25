import { Worker } from 'worker_threads';
import { createHash } from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createError } from '../../common/errors/http-error.js';

const RUBIK_PALETTE_KEYS = ['U', 'R', 'F', 'D', 'L', 'B'];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export class RubikService {
  constructor({ redis, config, metrics, logger }) {
    this.redis = redis;
    this.config = config;
    this.metrics = metrics;
    this.logger = logger;
    this.workerPath = path.join(__dirname, 'rubik.worker.js');
    this.activeWorkers = 0;
    this.waitQueue = [];
  }

  async solve(payload, userId) {
    await this.validatePayload(payload);

    const userPalette = userId ? await this.loadUserPalette(userId) : null;
    const requestPalette = payload.palette || null;

    const facelets = payload.facelets
      ? payload.facelets.toUpperCase()
      : await this.obtainFaceletsFromVision(
        payload.images,
        requestPalette || userPalette
      );
    this.validateFacelets(facelets);
    this.logFaceOrientation(facelets);

    const normalized = facelets.toUpperCase();
    const stateHash = createHash('sha1').update(normalized).digest('hex');
    const cacheKey = `rubik:${stateHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      return {
        ...parsed,
        cached: true,
        paletteApplied: Boolean(userPalette || requestPalette)
      };
    }

    const result = await this.runWithSlot(async () => {
      const started = Date.now();
      const solutionResult = await this.runSolver(normalized);
      const finished = Date.now();

      const response = {
        ...solutionResult,
        stateHash
      };

      if (this.metrics?.rubikSolveHistogram) {
        this.metrics.rubikSolveHistogram.observe(solutionResult.timeMs);
      }

      await this.redis.set(cacheKey, JSON.stringify(response), 'EX', this.config.rubik.cacheTtlSeconds);

      this.logger.info({ stateHash, duration: finished - started }, 'Rubik solved');

      return response;
    });

    return {
      ...result,
      cached: false,
      paletteApplied: Boolean(userPalette || requestPalette)
    };
  }

  logFaceOrientation(facelets) {
    if (typeof facelets !== 'string' || facelets.length !== 54) {
      return;
    }

    const faceMeta = [
      { name: 'Up', code: 'U', color: 'white', start: 0 },
      { name: 'Right', code: 'R', color: 'red', start: 9 },
      { name: 'Front', code: 'F', color: 'green', start: 18 },
      { name: 'Down', code: 'D', color: 'yellow', start: 27 },
      { name: 'Left', code: 'L', color: 'orange', start: 36 },
      { name: 'Back', code: 'B', color: 'blue', start: 45 }
    ];

    for (const face of faceMeta) {
      const slice = facelets.slice(face.start, face.start + 9);
      const center = slice[4];
      const logPayload = {
        face: face.name,
        expectedCenter: face.code,
        center,
        color: face.color,
        stickers: slice
      };

      if (center !== face.code) {
        this.logger.warn(logPayload, 'Rubik face orientation mismatch');
      } else {
        this.logger.info(logPayload, 'Rubik face orientation');
      }
    }
  }

  async runWithSlot(task) {
    const maxWorkers = Math.max(1, this.config?.rubik?.solverWorkers || 1);
    if (this.activeWorkers >= maxWorkers) {
      await new Promise((resolve) => this.waitQueue.push(resolve));
    }

    this.activeWorkers += 1;
    try {
      return await task();
    } finally {
      this.activeWorkers -= 1;
      const next = this.waitQueue.shift();
      if (next) next();
    }
  }

  async validatePayload(payload) {
    if (payload.format !== 'facelets') {
      throw createError.badRequest('Unsupported format');
    }

    if (!payload.facelets && (!payload.images || payload.images.length === 0)) {
      throw createError.badRequest('Either facelets or images must be provided');
    }

    if (payload.images) {
      if (!Array.isArray(payload.images) || payload.images.length < 6) {
        throw createError.badRequest('At least 6 images are required');
      }
    }

    if (payload.facelets) {
      this.validateFacelets(payload.facelets);
    }
  }

  validateFacelets(facelets) {
    if (typeof facelets !== 'string' || facelets.length !== 54) {
      throw createError.badRequest('Facelets string must be 54 characters');
    }

    const upper = facelets.toUpperCase();
    const counts = upper.split('').reduce((acc, char) => {
      acc[char] = (acc[char] || 0) + 1;
      return acc;
    }, {});

    const uniqueColors = Object.keys(counts);
    if (uniqueColors.length !== 6) {
      throw createError.badRequest('Cube must contain exactly 6 colors');
    }

    for (const color of uniqueColors) {
      if (counts[color] !== 9) {
        throw createError.badRequest('Each color must appear exactly 9 times');
      }
    }
  }

  async obtainFaceletsFromVision(images, palette) {
    const visionUrl = this.config?.rubik?.visionServiceUrl;
    if (!visionUrl) {
      throw createError.internal('Vision service URL not configured');
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);

      const body = {
        images
      };
      if (palette && typeof palette === 'object') {
        body.palette = palette;
      }

      const response = await fetch(`${visionUrl.replace(/\/$/, '')}/detect/cube`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal
      });

      clearTimeout(timeout);

      if (!response.ok) {
        this.logger.error({ status: response.status }, 'Vision service failed');
        throw createError.internal('Vision service failed to detect cube');
      }

      const data = await response.json();
      if (!data?.facelets) {
        throw createError.internal('Vision service returned invalid payload');
      }

      return String(data.facelets);
    } catch (error) {
      if (error.name === 'AbortError') {
        throw createError.internal('Vision service timeout');
      }
      if (error.statusCode) {
        throw error;
      }
      this.logger.error({ err: error }, 'Vision service call failed');
      throw createError.internal('Unable to contact vision service');
    }
  }

  async calibrate(payload, userId) {
    if (!userId) {
      throw createError.unauthorized('User context required for calibration');
    }

    if (!payload.images || !Array.isArray(payload.images) || payload.images.length < 6) {
      throw createError.badRequest('At least 6 images are required for calibration');
    }

    const palette = await this.requestCalibrationFromVision(payload.images);
    const normalized = this.normalizePalette(palette);
    await this.saveUserPalette(userId, normalized);

    return { palette: normalized };
  }

  async getPalette(userId) {
    if (!userId) {
      throw createError.unauthorized('User context required to fetch palette');
    }

    const palette = await this.loadUserPalette(userId);
    return { palette };
  }

  async savePalette(payload, userId) {
    if (!userId) {
      throw createError.unauthorized('User context required to update palette');
    }

    const normalized = this.normalizePalette(payload.palette, {
      errorFactory: () => createError.badRequest('Palette must contain 6 colours with RGB values between 0 and 255')
    });
    await this.saveUserPalette(userId, normalized);

    return { palette: normalized };
  }

  async clearPalette(userId) {
    if (!userId) {
      throw createError.unauthorized('User context required to clear palette');
    }

    await this.deleteUserPalette(userId);
  }

  async requestCalibrationFromVision(images) {
    const visionUrl = this.config?.rubik?.visionServiceUrl;
    if (!visionUrl) {
      throw createError.internal('Vision service URL not configured');
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);

      const response = await fetch(`${visionUrl.replace(/\/$/, '')}/calibrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images }),
        signal: controller.signal
      });

      clearTimeout(timeout);

      if (!response.ok) {
        this.logger.error({ status: response.status }, 'Vision calibration failed');
        throw createError.internal('Vision service failed to calibrate cube');
      }

      const data = await response.json();
      if (!data?.palette) {
        throw createError.internal('Vision service returned invalid calibration payload');
      }

      return Object.fromEntries(
        Object.entries(data.palette).map(([key, value]) => [
          key,
          Array.isArray(value) ? value.map((v) => Number(v)) : value
        ])
      );
    } catch (error) {
      if (error.name === 'AbortError') {
        throw createError.internal('Vision service calibration timeout');
      }
      if (error.statusCode) {
        throw error;
      }
      this.logger.error({ err: error }, 'Vision service calibration call failed');
      throw createError.internal('Unable to contact vision service');
    }
  }

  buildPaletteKey(userId) {
    return `rubik:palette:${userId}`;
  }

  async loadUserPalette(userId) {
    try {
      const stored = await this.redis.get(this.buildPaletteKey(userId));
      if (!stored) {
        return null;
      }
      const parsed = JSON.parse(stored);
      return this.normalizePalette(parsed);
    } catch (error) {
      this.logger.warn({ err: error, userId }, 'Failed to load Rubik palette from cache');
      return null;
    }
  }

  async saveUserPalette(userId, palette) {
    try {
      const normalized = this.normalizePalette(palette);
      await this.redis.set(this.buildPaletteKey(userId), JSON.stringify(normalized));
    } catch (error) {
      this.logger.warn({ err: error, userId }, 'Failed to persist Rubik palette');
      throw createError.internal('Failed to persist Rubik palette');
    }
  }

  async deleteUserPalette(userId) {
    try {
      await this.redis.del(this.buildPaletteKey(userId));
    } catch (error) {
      this.logger.warn({ err: error, userId }, 'Failed to remove Rubik palette');
      throw createError.internal('Failed to clear Rubik palette');
    }
  }

  normalizePalette(palette, { errorFactory } = {}) {
    const buildError = typeof errorFactory === 'function'
      ? errorFactory
      : () => createError.internal('Invalid palette payload');

    if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
      throw buildError();
    }

    const normalized = {};
    for (const key of RUBIK_PALETTE_KEYS) {
      const value = palette[key];
      if (!Array.isArray(value) || value.length < 3) {
        throw buildError();
      }

      const channels = value.slice(0, 3).map((channel) => {
        const numeric = Number(channel);
        if (!Number.isFinite(numeric)) {
          throw buildError();
        }
        const rounded = Math.round(numeric);
        if (rounded < 0 || rounded > 255) {
          throw buildError();
        }
        return Math.max(0, Math.min(255, rounded));
      });

      normalized[key] = channels;
    }

    return normalized;
  }

  runSolver(facelets) {
    return new Promise((resolve, reject) => {
      const worker = new Worker(this.workerPath);
      let settled = false;

      const timeoutMs = this.config.rubik.solverTimeoutMs;
      const timeoutHandle = setTimeout(() => {
        if (!settled) {
          settled = true;
          worker.terminate();
          reject(createError.internal('Rubik solver timed out'));
        }
      }, timeoutMs + 50);

      worker.once('message', (message) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutHandle);
        if (message.error) {
          reject(createError.badRequest(message.error));
        } else {
          resolve({
            moves: message.moves,
            length: message.length,
            timeMs: message.timeMs
          });
        }
      });

      worker.once('error', (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutHandle);
        reject(createError.internal(error.message));
      });

      worker.postMessage({ facelets, timeoutMs });
    });
  }
}
