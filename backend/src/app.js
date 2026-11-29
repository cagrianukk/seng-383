require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const childRoutes = require('./routes/childRoutes');
const taskRoutes = require('./routes/taskRoutes');
const eventRoutes = require('./routes/eventRoutes');
const statsRoutes = require('./routes/statsRoutes');
const entryRoutes = require('./routes/entryRoutes');
const summaryRoutes = require('./routes/summaryRoutes');
const documentRoutes = require('./routes/documentRoutes');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/children', childRoutes);
app.use('/api/children', taskRoutes);
app.use('/api/children', eventRoutes);
app.use('/api/children', statsRoutes);
app.use('/api/children', entryRoutes);
app.use('/api', summaryRoutes);
app.use('/api/children', documentRoutes);

app.use((req, res) => res.status(404).json({ error: 'Bulunamadı' }));

module.exports = app;
