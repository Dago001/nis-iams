import { z } from "zod";

export const loginSchema = z.object({
  service_number: z
    .string()
    .trim()
    .min(5, "Enter your official NIS Service Number (e.g. NIS/2020/00412)")
    .max(40, "Service Number must not exceed 40 characters")
    .regex(/^[A-Za-z0-9/_-]+$/, "Use only letters, numbers, slashes, hyphens or underscores"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const mfaVerifySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit numeric verification code"),
});

export type MfaVerifyFormValues = z.infer<typeof mfaVerifySchema>;

export const createApplicationSchema = z.object({
  name: z.string().trim().min(3, "Application name is required").max(160),
  acronym: z.string().trim().min(2, "Acronym is required").max(32),
  description: z.string().trim().min(10, "Provide a concise institutional description").max(2000),
  category_id: z.coerce.number().int().positive("Select an application category"),
  application_url: z.string().trim().url("Enter a valid application URL"),
  application_type: z.enum(["web", "api", "mobile", "desktop", "internal_service"]),
  hosting_environment: z.enum(["on_premise_hq", "zonal_server", "gov_cloud", "external_managed", "simulator"]),
  integration_method: z.enum(["oidc", "saml", "api", "legacy_adapter", "external_controlled", "local_secure_network"]),
  auth_protocol: z.enum(["oidc", "saml2", "oauth2", "api_key", "mtls", "legacy_adapter", "none"]),
  api_base_url: z.string().trim().url("Enter a valid API URL").or(z.literal("")).optional(),
  application_owner: z.string().trim().min(3, "Application owner is required").max(160),
  technical_administrator: z.string().trim().min(3, "Technical administrator is required").max(160),
  support_contact: z.string().trim().min(3, "Support contact is required").max(255),
  deployment_environment: z.enum(["production", "staging", "testing", "development"]),
  sso_enabled: z.boolean(),
});

export type CreateApplicationFormValues = z.infer<typeof createApplicationSchema>;

export const createOfficerSchema = z.object({
  service_number: z
    .string()
    .trim()
    .min(5, "Service Number is required")
    .max(40)
    .regex(/^[A-Za-z0-9/_-]+$/, "Invalid Service Number characters"),
  first_name: z.string().trim().min(2, "First name is required").max(100),
  last_name: z.string().trim().min(2, "Last name is required").max(100),
  email: z.string().trim().email("Enter a valid official email address"),
  directorate: z.string().trim().min(2, "Directorate is required").max(150),
  formation: z.string().trim().min(2, "Formation / Command is required").max(150),
  rank: z.string().trim().min(2, "Officer rank is required").max(120),
  role_ids: z.array(z.number().int().positive()).min(1, "Assign at least one RBAC role"),
});

export type CreateOfficerFormValues = z.infer<typeof createOfficerSchema>;
