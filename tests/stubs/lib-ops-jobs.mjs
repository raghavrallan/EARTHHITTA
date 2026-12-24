export async function enqueueShipment(orderId) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(`enqueueShipment:${orderId}`);
  }
  if (globalThis.__featureTest?.enqueueShipmentError) {
    throw new Error(String(globalThis.__featureTest.enqueueShipmentError));
  }
}

export async function retryFailedOpsJob(jobId) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(`retryFailedOpsJob:${jobId}`);
  }
  if (globalThis.__featureTest?.retryFailedOpsJobError) {
    throw new Error(String(globalThis.__featureTest.retryFailedOpsJobError));
  }
  return globalThis.__featureTest?.retryFailedOpsJobResult ?? { outcome: "requeued" };
}

export async function runOpsJobs(limit = 10) {
  const calls = globalThis.__featureTest?.calls;
  if (calls) {
    calls.push(`runOpsJobs:${limit}`);
  }
  if (globalThis.__featureTest?.runOpsJobsError) {
    throw new Error(String(globalThis.__featureTest.runOpsJobsError));
  }
  return globalThis.__featureTest?.runOpsJobsResult ?? { claimed: 0, done: 0, retried: 0 };
}
