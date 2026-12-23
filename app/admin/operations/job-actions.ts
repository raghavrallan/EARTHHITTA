"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { mapQueueShipmentError } from "@/app/admin/desk";
import { requireAdmin } from "@/lib/auth";
import { retryFailedOpsJob, runOpsJobs } from "@/lib/ops/jobs";

function back(message: string): never {
  redirect(`/admin/operations?notice=${encodeURIComponent(message)}`);
}

const jobIdSchema = z.uuid();

export async function retryFailedJob(formData: FormData): Promise<void> {
  await requireAdmin();
  const parsed = jobIdSchema.safeParse(String(formData.get("jobId") ?? ""));
  if (!parsed.success) {
    back("Choose a failed job to retry.");
  }

  let result;
  try {
    result = await retryFailedOpsJob(parsed.data);
  } catch (caught) {
    back(caught instanceof Error ? mapQueueShipmentError(caught.message) : "The job could not be retried.");
  }

  revalidatePath("/admin/operations");
  if (result.outcome === "not_found") {
    back("That job was not found.");
  }
  if (result.outcome === "not_failed") {
    back("Only failed jobs can be retried.");
  }
  if (result.outcome === "skipped_awb") {
    back("Shipment already has an airway bill. Job marked done without re-booking.");
  }
  back("Job re-queued. Run now or wait for the next cron pass.");
}

export async function runJobsNow(): Promise<void> {
  await requireAdmin();
  let summary;
  try {
    // Same batch size as claim_ops_jobs / /api/ops/jobs (service-role runner).
    summary = await runOpsJobs(10);
  } catch {
    back("Jobs could not run. Check the service-role key and courier settings.");
  }
  revalidatePath("/admin/operations");
  revalidatePath("/admin/orders");
  back(`Ran jobs: claimed ${summary.claimed}, done ${summary.done}, retried ${summary.retried}.`);
}
