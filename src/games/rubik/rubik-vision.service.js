import cv from '@techstark/opencv-js';

/**
 * Rubik Cube Detection Service using OpenCV.js
 * Native Node.js implementation with @techstark/opencv-js
 */
export class RubikVisionService {
  constructor({ logger }) {
    this.logger = logger?.child
      ? logger.child({ module: 'RubikVisionService' })
      : logger ?? console;

    this.faceColors = {
      'U': [0, 255, 255],    // Yellow (BGR)
      'R': [0, 0, 255],     // Red (BGR)
      'F': [0, 255, 0],     // Green (BGR)
      'D': [255, 255, 255], // White (BGR)
      'L': [0, 165, 255],   // Orange (BGR)
      'B': [255, 0, 0]      // Blue (BGR)
    };
    
    this.standardFaceOrder = ['U', 'R', 'F', 'D', 'L', 'B'];
    this.colorThreshold = 50;
  }

  /**
   * Detect Rubik cube from 6 face images
   * @param {string[]} base64Images - Array of 6 base64 encoded images
   * @returns {Promise<{facelets: string, visualization?: string}>}
   */
  async detectCube(base64Images) {
    if (!base64Images || base64Images.length < 6) {
      throw new Error('At least 6 images are required');
    }

    try {
      this.logger.info('Starting cube detection with OpenCV.js');

      // Decode base64 images to OpenCV Mat
      const images = base64Images.map(base64 => this.decodeBase64Image(base64));
      
      // Detect stickers for each face
      const faceStickers = [];
      for (let i = 0; i < images.length; i++) {
        const stickers = await this.detectStickers(images[i]);
        faceStickers.push(stickers);
        this.logger.debug({ face: i, stickers: stickers.length }, 'Detected stickers for face');
      }

      // Auto-detect face order based on center stickers
      const faceOrder = this.detectFaceOrder(faceStickers);
      this.logger.info({ faceOrder }, 'Detected face order');

      // Assign colors to stickers
      const assignments = this.assignColors(faceStickers, faceOrder);
      const facelets = assignments.join('');

      if (facelets.length !== 54) {
        throw new Error(`Failed to assemble 54 stickers, got ${facelets.length}`);
      }

      this.logger.info({ facelets, counts: this.countColors(facelets) }, 'Detection successful');

      // Create visualization
      let visualization = null;
      try {
        visualization = await this.createVisualization(facelets);
      } catch (error) {
        this.logger.warn({ err: error }, 'Visualization failed');
      }

      return {
        facelets,
        visualization
      };

    } catch (error) {
      this.logger.error({ err: error }, 'Cube detection failed');
      throw error;
    }
  }

  /**
   * Decode base64 image to OpenCV Mat
   */
  decodeBase64Image(base64) {
    try {
      // Remove data URL prefix if present
      const base64Data = base64.replace(/^data:image\/[a-z]+;base64,/, '');
      
      // Create image element for OpenCV.js
      const img = new Image();
      img.src = `data:image/jpeg;base64,${base64Data}`;
      
      // Convert to OpenCV Mat
      const mat = cv.imread(img);
      return mat;
    } catch (error) {
      throw new Error(`Failed to decode base64 image: ${error.message}`);
    }
  }

  /**
   * Detect stickers in a face image using grid division
   */
  async detectStickers(image) {
    try {
      const stickers = [];
      const height = image.rows;
      const width = image.cols;
      
      // Divide into 3x3 grid
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const x = Math.floor(col * width / 3);
          const y = Math.floor(row * height / 3);
          const w = Math.floor(width / 3);
          const h = Math.floor(height / 3);
          
          const rect = new cv.Rect(x, y, w, h);
          const roi = image.roi(rect);
          const color = this.getDominantColor(roi);
          stickers.push(color);
          roi.delete();
        }
      }
      
      return stickers;
    } catch (error) {
      this.logger.warn({ err: error }, 'Sticker detection failed');
      // Return placeholder colors
      return Array(9).fill({ bgr: [128, 128, 128] });
    }
  }

  /**
   * Get dominant color from image region
   */
  getDominantColor(image) {
    try {
      // Calculate mean color
      const mean = cv.mean(image);
      return { bgr: [mean[0], mean[1], mean[2]] };
    } catch (error) {
      return { bgr: [128, 128, 128] };
    }
  }

  /**
   * Auto-detect face order based on center stickers
   */
  detectFaceOrder(faceStickers) {
    const faceOrder = new Array(6);
    const usedFaces = new Set();
    
    // Analyze center stickers (index 4 in each face)
    const centerColors = faceStickers.map((stickers, index) => ({
      index,
      color: stickers[4], // Center sticker
      face: null
    }));

    // Match center colors to face colors
    for (const centerColor of centerColors) {
      let bestMatch = null;
      let bestDistance = Infinity;

      for (const [faceName, faceColor] of Object.entries(this.faceColors)) {
        if (usedFaces.has(faceName)) continue;

        const distance = this.colorDistance(centerColor.color.bgr, faceColor);
        if (distance < bestDistance && distance < this.colorThreshold) {
          bestDistance = distance;
          bestMatch = faceName;
        }
      }

      if (bestMatch) {
        faceOrder[centerColor.index] = bestMatch;
        usedFaces.add(bestMatch);
      }
    }

    // Fill remaining faces with standard order
    for (let i = 0; i < 6; i++) {
      if (!faceOrder[i]) {
        for (const face of this.standardFaceOrder) {
          if (!usedFaces.has(face)) {
            faceOrder[i] = face;
            usedFaces.add(face);
            break;
          }
        }
      }
    }

    return faceOrder;
  }

  /**
   * Calculate color distance between two BGR colors
   */
  colorDistance(color1, color2) {
    const b1 = color1[0] || color1.b || 0;
    const g1 = color1[1] || color1.g || 0;
    const r1 = color1[2] || color1.r || 0;
    
    const b2 = color2[0] || color2.b || 0;
    const g2 = color2[1] || color2.g || 0;
    const r2 = color2[2] || color2.r || 0;
    
    return Math.sqrt(
      Math.pow(b1 - b2, 2) + 
      Math.pow(g1 - g2, 2) + 
      Math.pow(r1 - r2, 2)
    );
  }

  /**
   * Assign colors to stickers using face-aware approach
   */
  assignColors(faceStickers, faceOrder) {
    const assignments = new Array(54);
    
    // Process each face
    for (let faceIndex = 0; faceIndex < 6; faceIndex++) {
      const faceName = faceOrder[faceIndex];
      const stickers = faceStickers[faceIndex];
      
      // Assign colors for this face
      for (let stickerIndex = 0; stickerIndex < 9; stickerIndex++) {
        const globalIndex = faceIndex * 9 + stickerIndex;
        const sticker = stickers[stickerIndex];
        
        // Find best matching color
        let bestMatch = faceName; // Default to face color
        let bestDistance = this.colorDistance(sticker.bgr, this.faceColors[faceName]);
        
        for (const [colorName, colorValue] of Object.entries(this.faceColors)) {
          const distance = this.colorDistance(sticker.bgr, colorValue);
          if (distance < bestDistance) {
            bestDistance = distance;
            bestMatch = colorName;
          }
        }
        
        assignments[globalIndex] = bestMatch;
      }
    }
    
    // Final balance to ensure exactly 9 of each color
    return this.balanceAssignments(assignments);
  }

  /**
   * Balance assignments to ensure exactly 9 of each color
   */
  balanceAssignments(assignments) {
    const counts = this.countColors(assignments.join(''));
    
    // If already balanced, return
    if (Object.values(counts).every(count => count === 9)) {
      return assignments;
    }
    
    // Find colors that need adjustment
    const excess = [];
    const deficit = [];
    
    for (const [color, count] of Object.entries(counts)) {
      if (count > 9) {
        excess.push({ color, count: count - 9 });
      } else if (count < 9) {
        deficit.push({ color, count: 9 - count });
      }
    }
    
    // Simple balancing: replace excess colors with deficit colors
    let excessIndex = 0;
    let deficitIndex = 0;
    
    for (let i = 0; i < assignments.length; i++) {
      if (excessIndex < excess.length && assignments[i] === excess[excessIndex].color) {
        if (deficitIndex < deficit.length) {
          assignments[i] = deficit[deficitIndex].color;
          deficit[deficitIndex].count--;
          if (deficit[deficitIndex].count === 0) {
            deficitIndex++;
          }
        }
        excess[excessIndex].count--;
        if (excess[excessIndex].count === 0) {
          excessIndex++;
        }
      }
    }
    
    return assignments;
  }

  /**
   * Create 2D visualization of the cube using OpenCV.js
   */
  async createVisualization(facelets) {
    try {
      const canvasSize = 600;
      const faceSize = canvasSize / 4;
      const stickerSize = faceSize / 3;
      
      // Create canvas
      const canvas = new cv.Mat(canvasSize * 0.75, canvasSize, cv.CV_8UC3, [240, 240, 240]);
      
      // Parse facelets into faces
      const faces = this.parseFacelets(facelets);
      
      // Draw faces in 2D layout
      this.drawFace2D(canvas, faces.U, { x: canvasSize/2 - faceSize/2, y: 0 }, stickerSize);
      this.drawFace2D(canvas, faces.L, { x: 0, y: faceSize }, stickerSize);
      this.drawFace2D(canvas, faces.F, { x: faceSize, y: faceSize }, stickerSize);
      this.drawFace2D(canvas, faces.R, { x: faceSize*2, y: faceSize }, stickerSize);
      this.drawFace2D(canvas, faces.B, { x: faceSize*3, y: faceSize }, stickerSize);
      this.drawFace2D(canvas, faces.D, { x: canvasSize/2 - faceSize/2, y: faceSize*2 }, stickerSize);
      
      // Encode to base64
      const canvasElement = document.createElement('canvas');
      canvasElement.width = canvas.cols;
      canvasElement.height = canvas.rows;
      cv.imshow(canvasElement, canvas);
      
      const base64 = canvasElement.toDataURL('image/png').split(',')[1];
      
      canvas.delete();
      
      return base64;
      
    } catch (error) {
      this.logger.error({ err: error }, 'Visualization creation failed');
      return null;
    }
  }

  /**
   * Parse facelets string into individual faces
   */
  parseFacelets(facelets) {
    const faces = {};
    for (let i = 0; i < 6; i++) {
      const faceName = this.standardFaceOrder[i];
      const startIdx = i * 9;
      const endIdx = startIdx + 9;
      faces[faceName] = facelets.slice(startIdx, endIdx);
    }
    return faces;
  }

  /**
   * Draw a face in 2D layout
   */
  drawFace2D(canvas, faceStickers, position, stickerSize) {
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const stickerIdx = row * 3 + col;
        const color = this.faceColors[faceStickers[stickerIdx]] || [128, 128, 128];
        
        const x = position.x + col * stickerSize;
        const y = position.y + row * stickerSize;
        
        // Draw sticker
        cv.rectangle(canvas, 
          new cv.Point2(x, y),
          new cv.Point2(x + stickerSize, y + stickerSize),
          color,
          -1
        );
        
        // Draw border
        cv.rectangle(canvas,
          new cv.Point2(x, y),
          new cv.Point2(x + stickerSize, y + stickerSize),
          [0, 0, 0],
          2
        );
      }
    }
  }

  /**
   * Create visualization from facelets string
   */
  async visualizeFromFacelets(facelets, format = 'png') {
    if (facelets.length !== 54) {
      throw new Error('Facelets string must be exactly 54 characters');
    }

    const visualization = await this.createVisualization(facelets);
    return {
      facelets,
      visualization
    };
  }

  /**
   * Count colors in facelets string
   */
  countColors(facelets) {
    const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    for (const char of facelets) {
      if (counts.hasOwnProperty(char)) {
        counts[char]++;
      }
    }
    return counts;
  }
}
