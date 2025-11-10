# QueueCTL - A CLI-Based Background Job Queue

`queuectl` is a minimal, production-grade job queue system built with Node.js and SQLite. It manages background jobs, handles retries with exponential backoff, and maintains a Dead Letter Queue (DLQ).

This was built as a solution for the Backend Developer Internship Assignment.

- **[Demo Link]**: (Link to your Google Drive demo video)

## 🚀 Features

-   **Enqueue Jobs**: Add jobs via a JSON string.
-   **Persistent Storage**: Jobs are stored in an SQLite database and survive restarts.
-   **Concurrent Workers**: Run multiple worker processes in parallel using Node's `cluster` module.
-   **Atomic Locking**: Workers use atomic database transactions to prevent job duplication.
-   **Retry & Backoff**: Failed jobs are automatically retried with configurable exponential backoff.
-   **Dead Letter Queue (DLQ)**: Jobs that exhaust all retries are moved to the DLQ.
-   **CLI Management**: All operations are handled through the `queuectl` command.

## 🛠️ Setup & Installation

1.  **Clone the repository:**
    ```bash
    git clone [https://github.com/your-username/queuectl.git](https://github.com/your-username/queuectl.git)
    cd queuectl
    ```
2.  **Install dependencies:**
    ```bash
    npm install
    ```
3.  **Link the CLI:**
    This makes the `queuectl` command available in your terminal.
    ```bash
    npm link
    ```
4.  **Verify installation:**
    ```bash
    queuectl --version
    ```

## ⚙️ Usage Examples

All data is stored in a `.queue/` directory in the project's root.

### 1. Configure the System

Set the default max retries to 2 for testing.

```bash
queuectl config set max-retries 2
queuectl config set base-backoff 2
queuectl config show

# 🔧 Current Configuration
# +--------------+---------+
# | Key          | Value   |
# +--------------+---------+
# | max-retries  | 2       |
# | base-backoff | 2       |
# +--------------+---------+
```

### 2. Start the Workers

Open a **new terminal** and run the workers. This process will run in the foreground.

```bash
# Start 2 worker processes
queuectl worker start --count 2

# [WORKER-1234] Worker started. Polling for jobs...
# [WORKER-1235] Worker started. Polling for jobs...
```

### 3. Enqueue Jobs

In your **original terminal**, add some jobs.

```bash
# A job that will succeed
queuectl enqueue '{"id":"job-success","command":"echo Hello World"}'

# A job that will fail once, then succeed (e.g., a file that doesn't exist)
# This command fails, but we'll manually create the file.
queuectl enqueue '{"id":"job-retry","command":"cat ./i-will-exist-soon.txt"}'

# A job that will fail permanently and go to the DLQ
queuectl enqueue '{"id":"job-fail","command":"not-a-real-command"}'

# A long-running job to test concurrency
queuectl enqueue '{"id":"job-long","command":"sleep 5 && echo Long job done"}'
```

### 4. Observe Worker Output

In your **worker terminal**, you will see the logs:

```
[WORKER-1234] Processing job job-success: echo Hello World
[WORKER-1234] Completed job job-success
[WORKER-1234] STDOUT: Hello World
...
[WORKER-1235] Processing job job-fail: not-a-real-command
[WORKER-1235] Failed job job-fail. Exit code: 127
[WORKER-1235] Failed job job-fail. Retrying in 4s (Attempt 1/2)
...
[WORKER-1234] Processing job job-retry: cat ./i-will-exist-soon.txt
[WORKER-1234] Failed job job-retry. Exit code: 1
[WORKER-1234] Failed job job-retry. Retrying in 4s (Attempt 1/2)
...
[WORKER-1235] Processing job job-fail: not-a-real-command
[WORKER-1235] Failed job job-fail. Exit code: 127
[WORKER-1235] Failed job job-fail permanently after 2 retries. Moving to DLQ.
```

### 5. Check Status

Back in your **first terminal**:

```bash
queuectl status

# 📊 Queue Status
# +--------------+---------+
# | State        | Count   |
# +--------------+---------+
# | Pending      | 1       |
# | Processing   | 1       |
# | Completed    | 1       |
# | Dead         | 1       |
# | Total        | 4       |
# +--------------+---------+
```

### 6. Manage the Dead Letter Queue (DLQ)

```bash
queuectl dlq list

# 💀 Dead Letter Queue
# +----------------+------------------------+----------+
# | ID             | Command                | Attempts |
# +----------------+------------------------+----------+
# | job-fail       | not-a-real-command     | 2        |
# +----------------+------------------------+----------+

# Let's "fix" the job and retry it
queuectl dlq retry job-fail

# The job is now 'pending'. The worker will pick it up and fail it again.
```

### 7. Testing the Retry Flow

While the `job-retry` is waiting, create the file it needs:

```bash
touch ./i-will-exist-soon.txt
echo "It worked!" > ./i-will-exist-soon.txt
```

Now, when the worker re-runs the job, it will succeed.

## 🏗️ Architecture Overview

-   **CLI (`bin/queuectl` + `commander`)**: The entry point. It parses commands and calls the appropriate command handler.
-   **Persistence (`src/core/db.js` + `better-sqlite3`)**: An SQLite database (`.queue/queue.db`) is the single source of truth. WAL mode is enabled for better concurrency.
-   **Job Logic (`src/core/job.js`)**: This module contains all SQL logic. The most critical function is `findAndLockJob()`, which uses an **atomic database transaction** to find a pending job and update its state to `processing`. This prevents race conditions between workers.
-   **Worker (`src/core/worker.js`)**: This is the consumer. It runs an infinite loop, polling the database for jobs. It executes commands using `child_process.exec`.
-   **Concurrency (`src/commands/worker.js` + `cluster`)**: The `worker start` command uses the Node.js `cluster` module to fork the main process. This creates multiple, independent worker processes that run in parallel, all polling the same database.
-   **Retry Logic (`src/core/worker.js`)**: When a job fails (non-zero exit code), `handleFailedJob` is called. It checks `attempts` vs. `max_retries` and either re-queues the job (state=`pending`) with a future `run_at` timestamp or moves it to the DLQ (state=`dead`).

## 💡 Assumptions & Trade-offs

-   **`worker stop`**: The `worker start` command runs in the foreground. The "stop" command is simply pressing **`Ctrl+C`**. A `SIGINT` handler is implemented to allow workers to shut down gracefully (finish their current job). A true `queuectl worker stop` command would require a complex daemon/PID management system, which was out of scope.
-   **Job Output**: Job `stdout` and `stderr` are logged by the worker that executed them, but they are not stored in the database. This is a common simplification for a minimal system.
-   **Configuration**: Config is stored in a simple JSON file (`.queue/config.json`). This is simple but not as robust as environment variables or a dedicated config service.
-   **Database**: `better-sqlite3` is synchronous, which simplifies the code (no `async/await` for DB calls) and is very fast, but it blocks the Node.js event loop during queries. For this I/O-bound (shell execution) workload, this is acceptable.

## 🧪 Testing Instructions

The core flows can be validated manually using the steps in the **Usage Examples** section.

1.  **Success**: `queuectl enqueue '{"id":"t1","command":"echo test"}'` -> Start worker -> `queuectl list -s completed`.
2.  **Retry & DLQ**: `queuectl config set max-retries 1` -> `queuectl enqueue '{"id":"t2","command":"exit 1"}'` -> Start worker -> Observe logs -> `queuectl dlq list`.
3.  **Concurrency**: `queuectl enqueue '{"id":"t3","command":"sleep 3"}'` -> `queuectl enqueue '{"id":"t4","command":"sleep 3"}'` -> `queuectl worker start -c 2`. Observe both jobs start processing simultaneously.
4.  **Persistence**: Enqueue a job, stop the workers (`Ctrl+C`), and restart them. The job will be processed.