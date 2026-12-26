import { redirect } from "next/navigation";
import { getUser } from "@/server/auth";

export default async function IndexPage() {
  const user = await getUser();
  redirect(user ? "/home" : "/sign-in");
}
