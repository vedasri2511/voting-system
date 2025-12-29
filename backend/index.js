const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const db = require('./db');
const app = express();

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

app.use(limiter);
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST'],
  credentials: true
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Error handler middleware
const errorHandler = (err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
};

// Input validation middleware
const registerValidation = [
  body('name').trim().notEmpty().escape(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 })
];

// Voter routes
app.post('/api/register', registerValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const [existingUser] = await db.query('SELECT id FROM voters WHERE email = ?', [email]);
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    await db.query(
      'INSERT INTO voters (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword]
    );
    res.json({ message: 'Registered successfully' });
  } catch (err) {
    next(err);
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const [users] = await db.query(
      'SELECT * FROM voters WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Don't send password in response
    delete user.password;
    res.json(user);
  } catch (err) {
    next(err);
  }
});

app.post('/api/vote', async (req, res) => {
  try {
    const { voterId, candidateId } = req.body;

    // Check if voter exists
    const [voters] = await db.query('SELECT id FROM voters WHERE id = ?', [voterId]);
    if (voters.length === 0) {
      return res.status(404).json({ error: 'Voter not found' });
    }

    // Check if candidate exists
    const [candidates] = await db.query('SELECT id FROM candidates WHERE id = ?', [candidateId]);
    if (candidates.length === 0) {
      return res.status(404).json({ error: 'Candidate not found' });
    }

    // Check if voter has already voted
    const [existingVotes] = await db.query(
      'SELECT id FROM votes WHERE voter_id = ?',
      [voterId]
    );
    if (existingVotes.length > 0) {
      return res.status(400).json({ error: 'You have already voted' });
    }

    await db.query(
      'INSERT INTO votes (voter_id, candidate_id) VALUES (?, ?)',
      [voterId, candidateId]
    );
    res.json({ message: 'Vote casted successfully' });
  } catch (err) {
    next(err);
  }
});

app.get('/api/results', async (req, res) => {
  try {
    const [results] = await db.query(`
      SELECT candidates.name AS candidateName, COUNT(votes.id) AS voteCount
      FROM candidates
      LEFT JOIN votes ON candidates.id = votes.candidate_id
      GROUP BY candidates.id
      ORDER BY voteCount DESC
    `);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

app.post('/api/register-candidate', registerValidation, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);

    const [existingCandidate] = await db.query(
      'SELECT id FROM candidates WHERE email = ?',
      [email]
    );
    if (existingCandidate.length > 0) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    await db.query(
      'INSERT INTO candidates (name, email, password) VALUES (?, ?, ?)',
      [name, email, hashedPassword]
    );
    res.json({ message: 'Candidate registered successfully' });
  } catch (err) {
    next(err);
  }
});

app.get('/api/candidates', async (req, res) => {
  try {
    const [candidates] = await db.query(
      'SELECT id, name, email FROM candidates'
    );
    res.json(candidates);
  } catch (err) {
    next(err);
  }
});

// Apply error handler
app.use(errorHandler);

app.listen(5000, () => console.log('🚀 Server running on http://localhost:5000'));
