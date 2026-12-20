import React from "react";
import { AlertCircle, Sparkles } from "lucide-react";
import type { DataClassification } from "@/lib/types";
import { cn, getClassificationBadgeClass } from "@/lib/utils";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-[12px] border border-border bg-card text-card-foreground",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("border-b border-border px-5 py-4", className)}>
      {children}
    </div>
  );
}

export function CardContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-[#382820] text-[#FFFCF6] hover:bg-[#795548] dark:bg-[#DCC4AA] dark:text-[#30251F] dark:hover:bg-[#E7DED2] disabled:opacity-50",
    secondary:
      "border border-border bg-card text-foreground hover:bg-muted disabled:opacity-50",
    outline:
      "border border-border bg-card text-foreground hover:bg-muted disabled:opacity-50",
    ghost: "hover:bg-muted text-foreground disabled:opacity-50",
    danger: "bg-[#93000A] text-white hover:bg-[#7A0008] disabled:opacity-50",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-[13px]",
    lg: "px-5 py-2.5 text-[14px]",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[8px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#795548] disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-[8px] border border-border bg-background/70 px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-[#795548] focus:bg-card focus:outline-none focus:ring-1 focus:ring-[#795548] disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-[8px] border border-border bg-background/70 px-3 py-2 text-[13px] text-foreground placeholder:text-muted-foreground focus:border-[#795548] focus:bg-card focus:outline-none focus:ring-1 focus:ring-[#795548] disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-[8px] border border-border bg-card px-3 py-2 text-[13px] text-foreground focus:border-[#795548] focus:outline-none focus:ring-1 focus:ring-[#795548] disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Badge({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        className
      )}
    >
      {children}
    </span>
  );
}

export function ClassificationBadge({
  classification,
}: {
  classification: DataClassification;
}) {
  return (
    <Badge className={getClassificationBadgeClass(classification)}>
      {classification === "AI Generated" ? (
        <Sparkles className="h-3 w-3" />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      )}
      {classification}
    </Badge>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn("animate-pulse rounded-[12px] bg-muted", className)}
      aria-hidden="true"
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-border bg-card/60 px-6 py-12 text-center">
      {icon && (
        <div className="mb-3 rounded-[8px] bg-[#F4E9DC] p-3 text-[#46291E] dark:bg-[#36281F] dark:text-[#E8D2BA]">
          {icon}
        </div>
      )}
      <h3 className="text-[14px] font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-[13px] text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function AIUnavailableBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-[12px] border border-[#DDB6A5] bg-[#F6E5DE] p-4 text-[#5C2A1E] dark:border-[#5C352C] dark:bg-[#3D221C] dark:text-[#F2C9BC]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="text-xs leading-relaxed">
        <p className="font-semibold">AI Service Unavailable</p>
        <p className="mt-0.5">{message}</p>
      </div>
    </div>
  );
}
