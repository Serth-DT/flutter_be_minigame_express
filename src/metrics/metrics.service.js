import client from 'prom-client';

export function createMetrics(config) {
  const register = new client.Registry();
  const prefix = config.metrics?.prefix || '';

  client.collectDefaultMetrics({
    register,
    prefix
  });

  const httpRequestsTotal = new client.Counter({
    name: `${prefix}http_requests_total`,
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'statusCode']
  });

  const httpRequestDuration = new client.Histogram({
    name: `${prefix}http_request_duration_seconds`,
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'statusCode'],
    buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5]
  });

  const wsConnectionsGauge = new client.Gauge({
    name: `${prefix}ws_connections_gauge`,
    help: 'Active WebSocket connections'
  });

  const rubikSolveHistogram = new client.Histogram({
    name: `${prefix}rubik_solve_ms`,
    help: 'Rubik solver duration in milliseconds',
    buckets: [10, 25, 50, 75, 100, 150, 200, 300, 500]
  });

  const invitesCreatedCounter = new client.Counter({
    name: `${prefix}invites_created_total`,
    help: 'Total invites created',
    labelNames: ['gameType']
  });

  const invitesAcceptedCounter = new client.Counter({
    name: `${prefix}invites_accepted_total`,
    help: 'Total invites accepted',
    labelNames: ['gameType']
  });

  const matchesStartedCounter = new client.Counter({
    name: `${prefix}matches_started_total`,
    help: 'Total matches started',
    labelNames: ['gameType']
  });

  const matchesFinishedCounter = new client.Counter({
    name: `${prefix}matches_finished_total`,
    help: 'Total matches finished',
    labelNames: ['gameType', 'result']
  });

  register.registerMetric(httpRequestsTotal);
  register.registerMetric(httpRequestDuration);
  register.registerMetric(wsConnectionsGauge);
  register.registerMetric(rubikSolveHistogram);
  register.registerMetric(invitesCreatedCounter);
  register.registerMetric(invitesAcceptedCounter);
  register.registerMetric(matchesStartedCounter);
  register.registerMetric(matchesFinishedCounter);

  return {
    register,
    httpRequestsTotal,
    httpRequestDuration,
    wsConnectionsGauge,
    rubikSolveHistogram,
    invitesCreatedCounter,
    invitesAcceptedCounter,
    matchesStartedCounter,
    matchesFinishedCounter
  };
}

