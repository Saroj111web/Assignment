// src/core/job.js

// A function to create all our prepared statements
function prepareStatements(db) {
      return {
            createJob: db.prepare(`
      INSERT INTO jobs (id, command, max_retries, base_backoff)
      VALUES (@id, @command, @max_retries, @base_backoff)
    `),
            findAndLockJob: db.prepare(`
      SELECT * FROM jobs
      WHERE state = 'pending' AND run_at <= strftime('%s', 'now')
      ORDER BY created_at ASC
      LIMIT 1
    `),
            updateJobState: db.prepare(`
      UPDATE jobs
      SET state = @state, updated_at = strftime('%s', 'now')
      WHERE id = @id
    `),
            lockJob: db.prepare(`
      UPDATE jobs
      SET state = 'processing', updated_at = strftime('%s', 'now')
      WHERE id = ? AND state = 'pending'
    `),
            requeueJob: db.prepare(`
      UPDATE jobs
      SET state = 'pending',
          attempts = @attempts,
          run_at = @run_at,
          updated_at = strftime('%s', 'now')
      WHERE id = @id
    `),
            getJob: db.prepare('SELECT * FROM jobs WHERE id = ?'),
            getJobsByState: db.prepare('SELECT * FROM jobs WHERE state = ?'),
            getStats: db.prepare("SELECT state, COUNT(*) as count FROM jobs GROUP BY state"),
      };
}

/**
 * Creates a new job in the database.
 */
function createJob(db, stmts, jobData, defaults) {
      const job = {
            ...jobData,
            max_retries: jobData.max_retries || defaults.maxRetries || 3,
            base_backoff: jobData.base_backoff || defaults.baseBackoff || 2,
      };

      if (!job.id || !job.command) {
            throw new Error('Job must have "id" and "command" properties.');
      }

      stmts.createJob.run(job);
      return job;
}

/**
 * This is the key atomic operation.
 * It finds a pending job, and in a single transaction,
 * locks it for processing. This prevents two workers
 * from grabbing the same job.
 */
function findAndLockJob(db, stmts) {
      let lockedJob = null;

      // 'transaction' executes the function in a database transaction.
      // If the function throws, the transaction is rolled back.
      // If it succeeds, it's committed.
      const findAndLockTx = db.transaction(() => {
            const job = stmts.findAndLockJob.get();
            if (!job) {
                  return; // No job found
            }

            // Attempt to lock the job we just found
            // The 'WHERE state = 'pending'' clause is the optimistic lock.
            // If another worker *just* grabbed it, its state will be 'processing'
            // and info.changes will be 0.
            const info = stmts.lockJob.run(job.id);

            if (info.changes > 0) {
                  // We got the lock!
                  lockedJob = job;
            }
      });

      try {
            findAndLockTx();
            if (lockedJob) {
                  // We return the *original* job object, but we know it's
                  // now 'processing' in the DB.
                  return { ...lockedJob, state: 'processing' };
            }
      } catch (err) {
            console.error('Transaction failed:', err);
      }

      return null;
}

/**
 * Updates a job's state (e.g., to 'completed' or 'dead')
 */
function updateJobState(db, stmts, id, state) {
      stmts.updateJobState.run({ id, state });
}

/**
 * Moves a job back to 'pending' for a retry at a future time.
 */
function requeueJob(db, stmts, id, newAttempts, nextRunAt) {
      stmts.requeueJob.run({
            id,
            attempts: newAttempts,
            run_at: nextRunAt,
      });
}

// ... other functions ...

module.exports = {
      prepareStatements,
      createJob,
      findAndLockJob,
      updateJobState,
      requeueJob,
      getJob: (db, stmts, id) => stmts.getJob.get(id),
      getJobsByState: (db, stmts, state) => stmts.getJobsByState.all(state),
      getStats: (db, stmts) => stmts.getStats.all(),
};