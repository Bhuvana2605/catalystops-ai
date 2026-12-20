import { z } from "zod";
import {
  COMMUNICATION_TYPES,
  OUTREACH_EMAIL_TYPES,
  REPORT_TYPES,
} from "@/lib/types";

export const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question or prompt.")
    .max(4000, "Prompt exceeds 4,000 character limit."),
});

export const eventPlannerInputSchema = z.object({
  eventId: z.string().min(1),
  title: z.string().trim().min(2).max(200),
  category: z.string().trim().min(2).max(100),
  eventDate: z.string().nullable().optional(),
  venue: z.string().nullable().optional(),
  description: z.string().max(2000).nullable().optional(),
  collaborators: z.array(z.string()).optional(),
  constraints: z.string().max(1500).optional(),
});

export const eventPlannerOutputSchema = z.object({
  preparation_timeline: z.array(
    z.object({
      phase: z.string(),
      timeframe: z.string(),
      objectives: z.array(z.string()),
    })
  ),
  task_checklist: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      priority: z.enum(["Low", "Medium", "High", "Urgent"]),
      proposed_responsibility: z.string().nullable(),
      suggested_due_days_before: z.number().int().nullable(),
      category: z.string(),
    })
  ),
  proposed_responsibilities: z.array(
    z.object({
      role: z.string(),
      duties: z.array(z.string()),
    })
  ),
  logistics_checklist: z.array(z.string()),
  marketing_plan: z.array(z.string()),
  risk_assessment: z.array(
    z.object({
      risk: z.string(),
      severity: z.enum(["Low", "Medium", "High"]),
      mitigation: z.string(),
    })
  ),
  event_day_agenda: z.array(
    z.object({
      time_slot: z.string(),
      session: z.string(),
      owner: z.string(),
    })
  ),
  post_event_follow_up: z.array(z.string()),
});

export const taskExtractionInputSchema = z.object({
  sourceText: z
    .string()
    .trim()
    .min(15, "Please paste at least 15 characters of meeting notes, email, or summary.")
    .max(8000, "Input text exceeds 8,000 character limit."),
  contextLabel: z.string().max(200).optional(),
});

export const taskExtractionOutputSchema = z.object({
  summary: z.string(),
  proposed_tasks: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      category: z.string(),
      priority: z.enum(["Low", "Medium", "High", "Urgent"]),
      assigned_responsibility: z.string().nullable(),
      due_date_text: z.string().nullable(),
      due_date_iso: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable(),
      deliverable: z.string().nullable().optional(),
      confidence_note: z.string(),
    })
  ),
});

export const taskPrioritizationOutputSchema = z.object({
  overall_focus: z.string(),
  prioritised_items: z.array(
    z.object({
      task_id: z.string(),
      recommended_rank: z.number().int(),
      recommended_priority: z.enum(["Low", "Medium", "High", "Urgent"]),
      rationale: z.string(),
    })
  ),
});

export const aiTemplateGenerationInputSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(10, "Please describe the event or recurring process in at least 10 characters.")
    .max(3000),
  eventType: z.string().max(100).optional(),
});

export const aiTemplateGenerationOutputSchema = z.object({
  name: z.string(),
  description: z.string(),
  category: z.string(),
  applicable_event_types: z.array(z.string()),
  owner_placeholders: z.array(
    z.object({
      key: z.string(),
      default_role: z.string(),
    })
  ),
  phases: z.array(
    z.object({
      name: z.string(),
      tasks: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
          default_owner_placeholder: z.string(),
          relative_deadline_guidance: z.string(),
          relative_offset_days: z.number().int().nullable(),
          anchor_type: z.enum([
            "event_start",
            "event_end",
            "registration_open",
            "registration_close",
            "submission_deadline",
            "manual",
          ]),
          deliverable: z.string().nullable(),
          default_priority: z.enum(["Low", "Medium", "High", "Urgent"]),
          is_optional: z.boolean(),
          is_recurring_weekly: z.boolean(),
        })
      ),
    })
  ),
  completion_rules: z.array(z.string()),
});

export const aiOutreachDraftInputSchema = z.object({
  emailType: z.enum(OUTREACH_EMAIL_TYPES),
  organisationName: z.string().trim().min(1).max(200),
  organisationWebsite: z.string().max(300).nullable().optional(),
  industry: z.string().max(150).nullable().optional(),
  pointOfContact: z.string().max(200).nullable().optional(),
  contactDesignation: z.string().max(200).nullable().optional(),
  outreachPurpose: z.string().trim().min(3).max(1000),
  collaborationDetails: z.string().max(2000).nullable().optional(),
  eventContext: z.string().max(1000).nullable().optional(),
  senderEmail: z.string().max(200).nullable().optional(),
  defaultCc: z.string().max(200).nullable().optional(),
  tone: z.string().max(100).optional(),
});

export const aiOutreachDraftOutputSchema = z.object({
  subject: z.string(),
  body: z.string(),
  recommended_cc: z.array(z.string()),
  suggested_next_step: z.string(),
});

export const communicationDraftInputSchema = z.object({
  communicationType: z.enum(COMMUNICATION_TYPES),
  tone: z.string().trim().min(2).max(100),
  purpose: z.string().trim().min(5).max(2000),
  recipientName: z.string().max(200).optional(),
  recipientEmail: z.string().max(200).optional(),
  relatedEventId: z.string().nullable().optional(),
  relatedPartnerId: z.string().nullable().optional(),
  includeDevCatalystCcPolicy: z.boolean().default(true),
});

export const communicationDraftOutputSchema = z.object({
  subject: z.string(),
  body: z.string(),
  suggested_to: z.array(z.string()),
  suggested_cc: z.array(z.string()),
  policy_note: z.string(),
});

export const partnershipAssistantInputSchema = z.object({
  partnerId: z.string().min(1),
  assistType: z.enum([
    "outreach_draft",
    "meeting_agenda",
    "collaboration_proposal",
    "follow_up_draft",
  ]),
  additionalContext: z.string().max(2000).optional(),
});

export const partnershipAssistantOutputSchema = z.object({
  title: z.string(),
  subject: z.string().nullable(),
  content: z.string(),
  recommended_cc: z.array(z.string()),
  suggested_next_steps: z.array(z.string()),
});

export const reportGenerationInputSchema = z.object({
  reportType: z.enum(REPORT_TYPES),
  title: z.string().trim().min(2).max(200).optional(),
  rawNotes: z.string().max(10000).optional(),
  relatedEventId: z.string().nullable().optional(),
  relatedPartnerId: z.string().nullable().optional(),
});

export const reportGenerationOutputSchema = z.object({
  title: z.string(),
  content_markdown: z.string(),
  verified_facts: z.array(z.string()),
  proposed_recommendations: z.array(z.string()),
});
