import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";

import { Eye, EyeOff, Ticket, Users, ChartNoAxesCombined, ShieldCheck } from "lucide-react";

import { apiRequest } from "@/lib/api";
import { useHelpdesk } from "@/lib/helpdesk-context";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({
    meta: [
      { title: "Sign In | Howell Service Desk" },
      {
        name: "description",
        content: "Howell Protection Systems internal service desk.",
      },
    ],
  }),
});

type AuthUser = {
  id: string;
  username: string;
  name?: string;
  email: string;
  roles: Array<{
    id: number;
    name: string;
  }>;
  role?: string | null;
};

type LoginResponse = {
  success: boolean;
  message: string;
  user: AuthUser;
};

type SessionResponse = {
  success: boolean;
  user: AuthUser;
};

function LoginPage() {
  const navigate = useNavigate();

  const { refreshCurrentUser } = useHelpdesk();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  // ----------------------------------------------------------
  // CHECK EXISTING SESSION
  // ----------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function checkSession() {
      try {
        const response = await apiRequest<SessionResponse>("/auth/me");

        if (!cancelled && response.success) {
          await refreshCurrentUser();

          if (!cancelled) {
            await navigate({ to: "/" });
          }
        }
      } catch {
        // No active session. Allow the user to log in.
      } finally {
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      }
    }

    void checkSession();

    return () => {
      cancelled = true;
    };
  }, [navigate, refreshCurrentUser]);

  // ----------------------------------------------------------
  // LOGIN
  // ----------------------------------------------------------

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isLoading || isCheckingSession) return;

    if (!username.trim() || !password) {
      setMessage("Please enter your username/email and password.");
      return;
    }

    setMessage("");
    setIsLoading(true);

    try {
      const response = await apiRequest<LoginResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: username.trim(),
          password,
        }),
      });

      if (!response.success) {
        throw new Error(response.message || "Login failed.");
      }

      // Load the authenticated user into Helpdesk context.
      const authenticatedUser = await refreshCurrentUser();

      if (!authenticatedUser) {
        throw new Error(
          "Login succeeded, but the user session could not be loaded. Please try again.",
        );
      }

      setMessage("Login successful. Redirecting...");

      await navigate({ to: "/" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  // ----------------------------------------------------------
  // LOGIN PAGE UI
  // ----------------------------------------------------------

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="grid min-h-screen lg:grid-cols-2">
        {/* LEFT BRANDING PANEL */}

        <section className="relative hidden overflow-hidden bg-[#142B46] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
          <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full border border-white/10" />
          <div className="absolute -bottom-40 -left-32 h-[450px] w-[450px] rounded-full border border-white/10" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-2xl font-bold text-[#142B46]">
              H
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-widest">HOWELL</h1>
              <p className="text-xs tracking-[0.2em] text-slate-300">PROTECTION SYSTEMS</p>
            </div>
          </div>

          <div className="relative z-10 max-w-xl">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-blue-300">
              Internal Service Desk
            </p>

            <h2 className="text-4xl font-bold leading-tight xl:text-5xl">
              Support that keeps
              <span className="block text-blue-300">work moving.</span>
            </h2>

            <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
              One centralized platform to manage employee requests, coordinate support teams and
              track service performance.
            </p>

            <div className="mt-12 space-y-7">
              <Feature
                icon={<Ticket size={21} />}
                title="Track service requests"
                description="Submit and monitor your requests in one place."
              />

              <Feature
                icon={<Users size={21} />}
                title="Connect with support teams"
                description="Get assistance from the right department."
              />

              <Feature
                icon={<ChartNoAxesCombined size={21} />}
                title="Monitor progress"
                description="Stay informed about updates and resolutions."
              />
            </div>
          </div>

          <p className="relative z-10 text-xs text-slate-400">
            © {new Date().getFullYear()} Howell Protection Systems. All rights reserved.
          </p>
        </section>

        {/* RIGHT LOGIN PANEL */}

        <section className="flex items-center justify-center px-5 py-12 sm:px-10">
          <div className="w-full max-w-md">
            {/* Mobile branding */}

            <div className="mb-10 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#142B46] text-xl font-bold text-white">
                H
              </div>

              <div>
                <h1 className="font-bold tracking-widest text-slate-900">HOWELL</h1>
                <p className="text-[10px] tracking-widest text-slate-500">PROTECTION SYSTEMS</p>
              </div>
            </div>

            <div className="mb-9">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-[#142B46]">
                <ShieldCheck size={25} />
              </div>

              <p className="mb-2 text-sm font-semibold text-blue-700">HOWELL SERVICE DESK</p>

              <h2 className="text-3xl font-bold tracking-tight text-slate-900">Welcome back</h2>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                Sign in with your employee account to access the service desk portal.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* USERNAME / EMAIL */}

              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Username or Email
                </label>

                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  disabled={isLoading || isCheckingSession}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Enter your username or email"
                  className="h-12 w-full rounded-lg border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              {/* PASSWORD */}

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Password
                </label>

                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    disabled={isLoading || isCheckingSession}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setMessage("");
                    }}
                    placeholder="Enter your password"
                    className="h-12 w-full rounded-lg border border-slate-200 bg-white px-4 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
                  />

                  <button
                    type="button"
                    disabled={isLoading || isCheckingSession}
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 disabled:opacity-50"
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>

              {/* SIGN IN BUTTON */}

              <button
                type="submit"
                disabled={isLoading || isCheckingSession}
                className="flex h-12 w-full items-center justify-center rounded-lg bg-[#142B46] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1e3c60] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCheckingSession
                  ? "Checking session..."
                  : isLoading
                    ? "Signing in..."
                    : "Sign In"}
              </button>

              {/* LOGIN MESSAGE */}

              {message && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm leading-6 text-blue-800"
                >
                  {message}
                </div>
              )}
            </form>

            <div className="mt-8 border-t border-slate-200 pt-6 text-center">
              <p className="text-xs text-slate-500">Authorized Howell employees only.</p>

              <p className="mt-2 text-xs text-slate-400">Internal Service Desk Portal</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

// ------------------------------------------------------------
// FEATURE COMPONENT
// ------------------------------------------------------------

function Feature({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-blue-300">
        {icon}
      </div>

      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>

        <p className="mt-1 text-sm leading-6 text-slate-400">{description}</p>
      </div>
    </div>
  );
}
