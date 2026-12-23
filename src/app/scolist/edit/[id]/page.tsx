"use client";

import { AppShell } from "@/components/layout/AppShell";
import { ScooterForm } from "@/components/scolist/ScooterForm";
import { useParams } from "next/navigation";

export default function EditScooterPage() {
  const { id } = useParams<{ id: string }>();
  return <AppShell hideNav><ScooterForm scooterId={id} /></AppShell>;
}
