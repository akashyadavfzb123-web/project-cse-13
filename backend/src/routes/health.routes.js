import { Router } from 'express';
import { env } from '../config/env.js';

const router = Router();

// GET /health — public health check.
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    roll_no: env.rollNo,
    problem: 3,
    commit: env.commit,
  });
});

export default router;
