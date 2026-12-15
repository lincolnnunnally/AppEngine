"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { canAccessEngineOwner } from "@/lib/auth/access";
import { addHolding, addTown, releaseHolding, renameHolder, setLaneStatus } from "@/lib/engine/towns";

// Saves from the town pages. OWNER ONLY, checked on the server before the form is read, like the CRM desk.
async function ownerOnly() {
  if (!(await canAccessEngineOwner())) redirect("/");
}

function back(form: FormData) {
  const town = String(form.get("town") ?? "").replace(/[^a-z0-9-]/g, "");
  const lane = String(form.get("lane") ?? "").replace(/[^a-z]/g, "");
  revalidatePath("/towns");
  if (town) {
    revalidatePath(`/towns/${town}`);
    redirect(`/towns/${town}${lane ? `?lane=${lane}` : ""}`);
  }
  redirect("/towns");
}

export async function addTownAction(form: FormData) {
  await ownerOnly();
  const saved = await addTown(form);
  revalidatePath("/towns");
  redirect(saved.slug ? `/towns/${saved.slug}` : "/towns");
}

export async function addHoldingAction(form: FormData) {
  await ownerOnly();
  await addHolding(form);
  back(form);
}

export async function renameHolderAction(form: FormData) {
  await ownerOnly();
  await renameHolder(form);
  back(form);
}

export async function releaseHoldingAction(form: FormData) {
  await ownerOnly();
  await releaseHolding(form);
  back(form);
}

export async function setLaneStatusAction(form: FormData) {
  await ownerOnly();
  await setLaneStatus(form);
  back(form);
}
