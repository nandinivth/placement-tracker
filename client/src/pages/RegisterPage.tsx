import { Link } from "react-router-dom";
import { AuthForm } from "../components/AuthForm";
import { useAuth } from "../context/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  return (
    <AuthForm
      title="Create your account"
      submitLabel="Create account"
      fields={[
        { name: "name", label: "Full name", type: "text", autoComplete: "name" },
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        { name: "password", label: "Password (8 characters or more)", type: "password", autoComplete: "new-password", minLength: 8 },
        { name: "confirm", label: "Confirm password", type: "password", autoComplete: "new-password", minLength: 8 },
      ]}
      onSubmit={async (v) => {
        if (v.password !== v.confirm) throw new Error("The two passwords do not match.");
        await register({ name: v.name, email: v.email, password: v.password });
      }}
      footer={<>Already registered? <Link to="/login" className="font-semibold text-accent">Sign in</Link></>}
    />
  );
}
