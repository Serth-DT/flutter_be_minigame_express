export function metricsMiddleware(metrics) {
  return (req, res, next) => {
    const route = req.route?.path || req.path || 'unknown';
    const end = metrics.httpRequestDuration.startTimer({
      method: req.method,
      route,
      statusCode: 'pending'
    });

    res.on('finish', () => {
      const labels = {
        method: req.method,
        route,
        statusCode: String(res.statusCode)
      };
      metrics.httpRequestsTotal.inc(labels);
      end({ statusCode: String(res.statusCode), method: req.method, route });
    });

    next();
  };
}

