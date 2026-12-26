import { Link } from "react-router-dom";
import { AuthForm } from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  return (
    <AuthForm
      title="Sign in to your tracker"
      submitLabel="Sign in"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
      ]}
      onSubmit={(v) => login({ email: v.email, password: v.password })}
      footer={<>New here? <Link to="/register" className="font-semibold text-accent">Create an account</Link></>}
    />
  );
}
