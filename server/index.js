const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const compression = require('compression');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const pkg = require('../package.json');

const nseRoutes = require('./routes/nseRoutes');
const signalRoutes = require('./routes/signalRoutes');
const learningRoutes = require('./routes/learningRoutes');
const journalRoutes = require('./routes/journalRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Hide the framework header; compress responses.
app.disable('x-powered-by');
app.use(compression());

// Security headers. The client loads Inter and JetBrains Mono from Google Fonts,
// and React/framer-motion/recharts set inline style attributes.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'"],
        'worker-src': ["'self'"],
        'manifest-src': ["'self'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'upgrade-insecure-requests': null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

// CORS: this is a personal local app, so only allow local origins.
// Add more with CORS_ORIGINS="https://a.example,https://b.example".
const allowedOrigins = new Set([
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  ...(process.env.CORS_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
]);
app.use(
  cors({
    origin(origin, callback) {
      // Requests without an Origin header (same-origin, curl, health checks) are allowed.
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
  })
);

// Body parsing
app.use(express.json({ limit: '1mb' }));

// Rate limiting for API routes
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per minute
  message: { error: 'Too many requests', message: 'Please wait before making more requests.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter rate limit for signal generation (expensive NSE calls)
const signalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Rate limited', message: 'Signal generation is limited to 10 requests per minute. Please wait.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/signals', signalLimiter);
app.use('/api/', apiLimiter);

// Health endpoint (useful for monitoring)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    version: pkg.version,
    memoryUsage: {
      rss: Math.round(process.memoryUsage().rss / 1024 / 1024) + 'MB',
      heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
    },
  });
});

// API Routes
app.use('/api/nse', nseRoutes);
app.use('/api/signals', signalRoutes);
app.use('/api/learning', learningRoutes);
app.use('/api/journal', journalRoutes);

// 404 handler for API routes
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Serve static files from client build
const buildPath = path.join(__dirname, '../client/build');
if (fs.existsSync(buildPath)) {
  app.use(
    express.static(buildPath, {
      maxAge: '1d',
      etag: true,
    })
  );

  // SPA fallback
  app.get('*', (req, res) => {
    res.sendFile(path.join(buildPath, 'index.html'));
  });
}

// Global error handler. Details go to the server log, not to the client.
app.use((err, req, res, _next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body too large' });
  }
  console.error('Unhandled error:', err && err.stack ? err.stack : err);
  res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  Options Signal Engine v${pkg.version}`);
    console.log('  ------------------------------------');
    console.log(`  Server:      http://localhost:${PORT}`);
    console.log(`  Health:      http://localhost:${PORT}/api/health`);
    console.log(`  Environment: ${IS_PROD ? 'production' : process.env.NODE_ENV || 'development'}\n`);
  });
}

module.exports = app;