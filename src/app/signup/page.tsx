"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button, Card, CardContent, Input } from "@/components/ui/primitives";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [supabaseEnabled, setSupabaseEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setSupabaseEnabled(Boolean(d?.database?.supabaseConfigured)))
      .catch(() => setSupabaseEnabled(false));
  }, []);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseEnabled) {
      toast({
        title: "Supabase not configured",
        description: "Configure Supabase credentials in .env.local or use Recruiter Demo Mode.",
        variant: "info",
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, is_demo_user: false },
        },
      });
      if (error) throw error;
      toast({
        title: "Account created",
        description: "Check your email to confirm or sign in if auto-confirm is enabled.",
        variant: "success",
      });
      router.push("/login");
    } catch (err) {
      toast({
        title: "Sign up failed",
        description: err instanceof Error ? err.message : "Could not create account",
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>

        <Card>
          <CardContent className="space-y-4 p-6">
            <div>
              <h1 className="font-editorial text-2xl font-medium tracking-tight">
                Create Workspace Account
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                Each authenticated user receives isolated operational records protected by
                Supabase Row Level Security.
              </p>
            </div>

            <form onSubmit={handleSignup} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium">Full Name</label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Bhuvana Sri Chikoti"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Email</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Password</label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                />
              </div>
              <Button
                type="submit"
                disabled={loading || supabaseEnabled === false}
                className="w-full"
              >
                <UserPlus className="h-4 w-4" />
                {loading
                  ? "Creating Account..."
                  : supabaseEnabled === false
                  ? "Supabase Env Not Configured"
                  : "Create Account"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
