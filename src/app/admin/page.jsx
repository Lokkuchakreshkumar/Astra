import { AdminApp } from "@/components/admin/admin-app";

export const metadata = {
  title: "Astra Admin — Agent & Harness Runtime Control",
  description:
    "Configure autonomous agent capabilities, deterministic firewall policies, container sandbox isolation, and runtime parameters for Astra Agent Harness.",
};

export default function AdminPage() {
  return <AdminApp />;
}
