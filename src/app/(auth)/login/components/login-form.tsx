"use client";

import { useState } from "react";
import Image from "next/image";
import { useForm, SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRouter } from "next/navigation";
import { Toaster, toast } from "react-hot-toast";
import { Eye, EyeOff } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(6, { message: "Password must be at least 6 characters" }),
});

type LoginFormInputs = z.infer<typeof loginSchema>;

export const LoginForm = () => {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [factors, setFactors] = useState<{ id: string; name?: string }[]>([]);
  const [factorId, setFactorId] = useState("");
  const [code, setCode] = useState("");
  const [setupRequired, setSetupRequired] = useState(false);
  const [enrollment, setEnrollment] = useState<{
    qrCode?: string;
    secret: string;
  } | null>(null);
  const authenticating = setupRequired || Boolean(factorId);

  const {
    register,
    handleSubmit,
    resetField,
    formState: { errors },
  } = useForm<LoginFormInputs>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit: SubmitHandler<LoginFormInputs> = async (data) => {
    if (factorId && !/^\d{6}$/.test(code)) {
      toast.error("Enter the six-digit code from your authenticator.");
      return;
    }
    setIsSubmitting(true);
    toast.loading("Signing in...");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          ...(factorId
            ? { code: { factorId, value: code } }
            : setupRequired
              ? { setup: true }
              : {}),
        }),
      });

      const result = await res.json();
      toast.dismiss();

      if (!res.ok) {
        toast.error(result.message || "An error occurred");
      } else if (result.status === "mfa_required" && result.factors?.length) {
        setSetupRequired(false);
        setEnrollment(null);
        setFactors(result.factors);
        setFactorId(result.factors[0].id);
        setCode("");
      } else if (result.status === "setup_required") {
        setSetupRequired(true);
      } else if (
        result.status === "setup_verification_required" &&
        typeof result.factorId === "string" &&
        typeof result.secret === "string"
      ) {
        const prefix = "data:image/svg+xml;utf-8,";
        const qrCode =
          typeof result.qrCode === "string" && result.qrCode.startsWith(prefix)
            ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.qrCode.slice(prefix.length))}`
            : undefined;
        setEnrollment({ qrCode, secret: result.secret });
        setSetupRequired(false);
        setFactorId(result.factorId);
        setCode("");
      } else if (result.status === "authenticated") {
        resetField("password");
        setEnrollment(null);
        setCode("");
        toast.success("Login successful! Redirecting...");
        router.push("/dashboard");
      } else {
        toast.error("The server did not complete sign-in.");
      }
    } catch {
      toast.dismiss();
      toast.error("Failed to connect to the server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Toaster position="top-right" />

      <div className="card w-full max-w-md bg-base-100 shadow-xl">
        <div className="card-body items-center text-center">
          <Image
            src="/image/health-pal-logo.png"
            width={70}
            height={70}
            alt="Health Pal Logo"
            className="rounded-lg"
          />

          <h1 className="text-2xl font-bold text-primary mt-2">
            Health Pal Admin
          </h1>

          <p className="text-base-content/60">
            Sign in to manage your dashboard
          </p>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="mt-4 flex w-full flex-col gap-4 text-left"
          >
            <div className="form-control w-full">
              <label className="label">
                <span className="label-text">Email</span>
              </label>
              <input
                type="email"
                placeholder="admin@healthpal.com"
                readOnly={authenticating}
                className={`input input-bordered w-full ${errors.email ? "input-error" : ""}`}
                {...register("email")}
              />
              {errors.email && (
                <label className="label">
                  <span className="label-text-alt text-error">
                    {errors.email.message}
                  </span>
                </label>
              )}
            </div>

            <div className="form-control w-full">
              <div className="flex justify-between">
                <label className="label">
                  <span className="label-text">Password</span>
                </label>
                {/* <label className="label">
                                    <a
                                        href="#"
                                        className="link link-primary label-text-alt"
                                    >
                                        Forgot password?
                                    </a>
                                </label> */}
              </div>

              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  readOnly={authenticating}
                  className={`input input-bordered w-full pr-10 ${errors.password ? "input-error" : ""}`}
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-gray-400"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
              {errors.password && (
                <label className="label">
                  <span className="label-text-alt text-error">
                    {errors.password.message}
                  </span>
                </label>
              )}
            </div>

            {setupRequired && (
              <p>
                Set up an authenticator app to finish signing in. You only need
                to do this once.
              </p>
            )}
            {enrollment && (
              <div className="rounded-lg border border-base-300 p-4">
                <p>
                  Scan this QR code in your authenticator app, then enter the
                  current six-digit code.
                </p>
                {enrollment.qrCode && (
                  <Image
                    src={enrollment.qrCode}
                    alt="Scan this QR code in your authenticator app"
                    width={176}
                    height={176}
                    unoptimized
                    className="mx-auto my-3 rounded bg-white p-2"
                  />
                )}
                <details>
                  <summary>Enter the setup key manually</summary>
                  <code className="break-all">{enrollment.secret}</code>
                </details>
              </div>
            )}
            {factorId && (
              <>
                {factors.length > 1 && (
                  <label className="form-control gap-2">
                    <span className="label-text">Authenticator</span>
                    <select
                      className="select select-bordered w-full"
                      value={factorId}
                      onChange={(event) => {
                        setFactorId(event.target.value);
                        setCode("");
                      }}
                    >
                      {factors.map((factor, index) => (
                        <option key={factor.id} value={factor.id}>
                          {factor.name || `Authenticator ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="form-control gap-2">
                  <span className="label-text">Authenticator code</span>
                  <input
                    className="input input-bordered w-full"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, ""))
                    }
                  />
                </label>
              </>
            )}

            <button
              type="submit"
              className="btn btn-primary w-full mt-4"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="loading loading-spinner"></span>
              ) : factorId ? (
                "Verify code"
              ) : setupRequired ? (
                "Set up authenticator"
              ) : (
                "Sign In"
              )}
            </button>
            {authenticating && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={isSubmitting}
                onClick={() => {
                  setFactors([]);
                  setFactorId("");
                  setCode("");
                  setSetupRequired(false);
                  setEnrollment(null);
                  resetField("password");
                }}
              >
                Back to sign in
              </button>
            )}
          </form>

          <div className="mt-4 text-xs text-base-content/60">
            Protected by Health Pal Security
          </div>
        </div>
      </div>
    </>
  );
};
