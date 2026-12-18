import { redirect } from "next/navigation";

export default function SettingRedirectPage() {
  redirect("/akun?tab=setting");
}
