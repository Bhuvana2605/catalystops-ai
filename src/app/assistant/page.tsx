import { redirect } from "next/navigation";

export default function LegacyAssistantRedirect() {
  redirect("/tasks?extract=1");
}
