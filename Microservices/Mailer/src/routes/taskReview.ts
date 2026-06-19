/**
 * Task Review routes.
 *
 * GET  /task-review/:verificationCode  — show task review form
 * POST /task-review/:verificationCode  — submit review (rating + comments)
 */
import { Router, Request, Response } from 'express';
import { pool, queryOne } from '../db.js';
import { childLogger } from '../logger.js';

const log = childLogger('routes:taskReview');
export const taskReviewRouter = Router();

interface TaskReviewDetails {
  id_task: number;
  task_title: string | null;
  id_app_user: number | null;
  agent_name: string | null;
  verification_code: string;
}

async function getTaskDetails(verificationCode: string): Promise<TaskReviewDetails | null> {
  return queryOne<TaskReviewDetails>(
    `SELECT tr.id_task, tr.verification_code, tr.id_app_user,
            a.agent_name, null AS task_title
     FROM mailer.task_reviews tr
     LEFT JOIN mailer.agents a ON a.id_agent = tr.id_app_user
     WHERE tr.verification_code = $1
     LIMIT 1`,
    [verificationCode]
  );
}

taskReviewRouter.get('/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };

  const task = await getTaskDetails(verificationCode);
  if (!task) {
    return res.status(404).json({ error: 'Task review not found', data: null });
  }

  res.json({ error: null, data: task });
});

taskReviewRouter.post('/:verificationCode', async (req: Request, res: Response) => {
  const { verificationCode } = req.params as { verificationCode: string };
  const { idAppUser, idTask, rating, comments } = req.body as Record<string, string>;

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `UPDATE mailer.task_reviews
         SET rating = $1, comments = $2, review_by = $3
         WHERE verification_code = $4 AND id_task = $5`,
        [
          parseInt(rating ?? '0', 10),
          comments ?? '',
          parseInt(idAppUser ?? '0', 10),
          verificationCode,
          parseInt(idTask ?? '0', 10),
        ]
      );

      // Expire the verification code by removing it
      await client.query(
        `UPDATE mailer.task_reviews
         SET verification_code = NULL
         WHERE verification_code = $1`,
        [verificationCode]
      );

      await client.query('COMMIT');
      res.json({ error: null });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    log.error({ err, verificationCode }, 'ProcessTaskReview error');
    res.status(500).json({ error: 'Error processing task review' });
  }
});
