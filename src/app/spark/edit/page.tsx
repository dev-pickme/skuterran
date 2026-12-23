"use client";

import { AppShell } from "@/components/layout/AppShell";
import { AddParkingSpotForm } from "@/components/spark/AddParkingSpotForm";

export default function EditParkingSpotPage() {
  return (
    <AppShell fullBleed hideNav>
      <AddParkingSpotForm />
    </AppShell>
  );
}
