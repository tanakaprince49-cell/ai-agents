import { googleAuthConfigured } from "@/lib/session";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <LoginForm googleEnabled={googleAuthConfigured()} />
    </div>
  );
}
