"use client";

import * as React from "react";
import { Building2, KeyRound, Mail, Phone, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal/PortalShell";
import { Card } from "@/components/ui/primitives";

export default function SupportPage() {
  return (
    <PortalShell
      title="Help & Institutional Support"
      subtitle="Nigeria Immigration Service ICT Service Desk, Access Governance & Onboarding Assistance."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-2.5 text-[#123B27]">
            <Building2 className="h-5 w-5 text-[#207027]" />
            <h2 className="text-base font-semibold">NIS ICT Service Desk</h2>
          </div>
          <p className="mt-2 text-sm text-[#4A5D52]">
            For Service Number login issues, MFA token resets, or application connectivity defects,
            contact the Service Headquarters ICT Support Desk.
          </p>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center gap-2 text-[#10241A]">
              <Mail className="h-4 w-4 text-[#207027]" />
              <span>ict-servicedesk@immigration.gov.ng</span>
            </div>
            <div className="flex items-center gap-2 text-[#10241A]">
              <Phone className="h-4 w-4 text-[#207027]" />
              <span>+234 (0) 9 870 0100 (Mon–Fri, 08:00–17:00 WAT)</span>
            </div>
          </dl>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2.5 text-[#123B27]">
            <KeyRound className="h-5 w-5 text-[#207027]" />
            <h2 className="text-base font-semibold">Requesting Application Access</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[#4A5D52]">
            NIS-IAMS enforces least-privilege access. Officers only see applications approved for
            their Directorate, Formation, or explicit assignment. To request access to an additional
            application, submit an official request through your Directorate Administrator citing
            your Service Number and operational justification.
          </p>
        </Card>

        <Card className="p-6 md:col-span-2">
          <div className="flex items-center gap-2.5 text-[#123B27]">
            <ShieldCheck className="h-5 w-5 text-[#207027]" />
            <h2 className="text-base font-semibold">Cybersecurity &amp; Session Policy</h2>
          </div>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-[#4A5D52]">
            <li>Never share your NIS Service Number credentials or 6-digit TOTP authenticator codes.</li>
            <li>Sessions automatically lock after 30 minutes of inactivity and expire after 8 hours.</li>
            <li>Applications marked <strong>Separate Login</strong> are not yet OIDC/SAML federated and will prompt for their own credentials until migrated.</li>
            <li>All launches, access denials, and administrative actions are permanently recorded in the tamper-evident audit trail.</li>
          </ul>
        </Card>
      </div>
    </PortalShell>
  );
}
