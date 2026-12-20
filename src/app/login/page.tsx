"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button, Card, CardContent, Input } from "@/components/ui/primitives";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [supabaseEnabled, setSupabaseEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d) => setSupabaseEnabled(Boolean(d?.database?.supabaseConfigured)))
      .catch(() => setSupabaseEnabled(false));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseEnabled) {
      toast({
        title: "Supabase Auth not configured",
        description: "Use Recruiter Demo Mode below or add Supabase keys to .env.local.",
        variant: "info",
      });
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast({ title: "Signed in successfully", variant: "success" });
      router.push("/");
      router.refresh();
    } catch (err) {
      toast({
        title: "Sign in failed",
        description: err instanceof Error ? err.message : "Invalid credentials",
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEnterDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) throw new Error("Failed to initialize demo workspace");
      toast({
        title: "Isolated Demo Workspace Ready",
        description: "Loaded verified DevCatalyst public data + simulated operations.",
        variant: "success",
      });
      router.push("/");
      router.refresh();
    } catch (err) {
      toast({
        title: "Could not enter demo mode",
        description: err instanceof Error ? err.message : "Unexpected error",
        variant: "error",
      });
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#382820] font-editorial text-lg font-semibold text-[#FFFCF6]">
            C
          </div>
          <h1 className="mt-3 font-editorial text-[28px] font-medium tracking-tight text-foreground">
            CatalystOps AI
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Editorial Business Operations & Virtual Assistance Workspace
          </p>
        </div>

        <Card>
          <CardContent className="space-y-5 p-6">
            <div className="rounded-[10px] border border-[#DCC4AA] bg-[#F4E9DC]/70 p-4 dark:border-[#543E30] dark:bg-[#36281F]/60">
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#795548] dark:text-[#DCC4AA]" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">
                    Recruiter Portfolio Demo Mode
                  </p>
                  <p className="mt-0.5 leading-relaxed text-muted-foreground">
                    Explore an isolated demo workspace preloaded with verified public
                    DevCatalyst records and realistic simulated operations — no private
                    account required.
                  </p>
                  <Button
                    type="button"
                    onClick={handleEnterDemo}
                    disabled={demoLoading}
                    className="mt-3 w-full"
                  >
                    {demoLoading ? "Preparing Isolated Workspace..." : "Launch Demo Workspace"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 shrink-0 text-[11px] font-medium text-muted-foreground">
                Or sign in with Supabase Auth
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            <form onSubmit={handleLogin} className="space-y-3.5">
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                disabled={loading || supabaseEnabled === false}
                className="w-full"
              >
                <Lock className="h-3.5 w-3.5" />
                {loading
                  ? "Signing in..."
                  : supabaseEnabled === false
                  ? "Supabase Env Not Configured (Use Demo Mode)"
                  : "Sign in to Workspace"}
              </Button>
            </form>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Need an isolated account?</span>
              <Link href="/signup" className="font-semibold text-[#795548] hover:underline dark:text-[#DCC4AA]">
                Create account
              </Link>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-start gap-2.5 rounded-[10px] border border-border bg-card p-3.5 text-[11px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#283322] dark:text-[#B8C5AD]" />
          <p>
            CatalystOps AI is an independent portfolio prototype by Bhuvana Sri Chikoti,
            inspired by publicly available DevCatalyst information. Not an official
            DevCatalyst internal system.
          </p>
        </div>
      </div>
    </div>
  );
}
