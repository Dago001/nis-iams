import { describe, expect, it } from "vitest";
import { createApplicationSchema, createOfficerSchema, loginSchema, mfaVerifySchema } from "./schemas";

describe("NIS-IAMS Zod Validation Schemas", () => {
  it("validates official NIS Service Number login input and rejects telephone/invalid strings", () => {
    expect(
      loginSchema.safeParse({
        service_number: "NIS/2020/00412",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        service_number: "+234 803 123 4567",
        password: "NisOfficer@2026!Pass",
      }).success
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        service_number: "NIS/2020/00412",
        password: "short",
      }).success
    ).toBe(false);
  });

  it("validates 6-digit numeric TOTP MFA codes strictly", () => {
    expect(mfaVerifySchema.safeParse({ code: "482910" }).success).toBe(true);
    expect(mfaVerifySchema.safeParse({ code: "48291" }).success).toBe(false);
    expect(mfaVerifySchema.safeParse({ code: "abcdef" }).success).toBe(false);
  });

  it("validates application registry submission payload", () => {
    const valid = createApplicationSchema.safeParse({
      name: "Passport Adjudication Portal",
      acronym: "PIAP",
      description: "Official passport processing and biometric verification platform.",
      category_id: 1,
      application_url: "https://passport.internal.immigration.gov.ng",
      application_type: "web",
      hosting_environment: "on_premise_hq",
      integration_method: "oidc",
      auth_protocol: "oidc",
      application_owner: "Passport Directorate",
      technical_administrator: "ICT Operations",
      support_contact: "passport-ict@immigration.gov.ng",
      deployment_environment: "production",
      sso_enabled: true,
    });
    expect(valid.success).toBe(true);
  });

  it("requires at least one RBAC role when provisioning an officer", () => {
    const missingRole = createOfficerSchema.safeParse({
      service_number: "NIS/2026/00999",
      first_name: "Tunde",
      last_name: "Adeyemi",
      email: "t.adeyemi@immigration.gov.ng",
      directorate: "Operations",
      formation: "Abuja Command",
      rank: "SI",
      role_ids: [],
    });
    expect(missingRole.success).toBe(false);
  });
});
