import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  FileWarning,
  ArrowRight,
  Check,
  AlertTriangle,
  Mail,
  Pencil,
  XCircle,
  Wallet,
  TrendingUp,
  Sparkles,
  ShieldCheck,
  SearchCheck,
  MessageSquareText,
  ClipboardCheck,
} from "lucide-react";
import { getShowById } from "@/lib/queries";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  Field,
} from "@/components/ui/card";
import { StatusBadge, DealTypeBadge, PlainBadge } from "@/components/ui/badge";
import { calculateSettlement } from "@/lib/dealMath";
import { formatMoney, formatShowDateFull } from "@/lib/format";
import type { Settlement, Recoup } from "@/db/schema";
import { Logomark } from "@/components/brand/logo";

const RECOUP_LABELS: Record<Recoup["category"], string> = {
  marketing: "Marketing",
  hospitality_overage: "Hospitality overage",
  production_overage: "Production overage",
  prior_advance: "Prior advance",
  damages: "Damages",
  other: "Other",
};

type ShowData = NonNullable<Awaited<ReturnType<typeof getShowById>>>;
type DealData = ShowData["deal"];
type ExpenseData = ShowData["expenses"][number];
type CalcResult = ReturnType<typeof calculateSettlement>;

type RiskSeverity = "high" | "medium" | "low";
type ReviewConfidence = "high" | "medium" | "low";

type RiskFlag = {
  severity: RiskSeverity;
  title: string;
  description: string;
  source: string;
  recommendation: string;
};

type MemoryPattern = {
  title: string;
  whyItMatters: string;
  prevention: string;
};

export default async function SettlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getShowById(id);
  if (!data) notFound();

  const { show, artist, deal, ticketSales, expenses, settlement, recoups } =
    data;

  if (!deal) {
    return (
      <div className="px-12 py-10 max-w-4xl">
        <BackLink showId={show.id} />
        <div className="text-[13px] text-ink-400">
          No deal entered for this show. Settlement can&apos;t run yet.
        </div>
      </div>
    );
  }

  const calc = calculateSettlement({
    deal,
    ticketSales,
    expenses,
    venueCapacity: data.venue?.capacity ?? undefined,
  });

  const grossSoFar = ticketSales.reduce((sum, t) => sum + t.gross, 0);
  const totalFees = ticketSales.reduce((sum, t) => sum + t.fees, 0);
  const totalExpenses = expenses
    .filter((e) => !e.absorbedByVenue)
    .reduce((sum, e) => sum + e.amount, 0);

  const disputedRecoups = recoups.filter((r) => r.status === "disputed");
  const isDisputed =
    settlement?.status === "disputed" ||
    settlement?.status === "revised" ||
    !!settlement?.disputedAt;

  const disputedRecoupValue = disputedRecoups.reduce(
    (s, r) => s + r.amount,
    0
  );

  return (
    <div
      className={`px-12 py-10 max-w-7xl ${
        isDisputed
          ? "bg-gradient-to-b from-rose-50/30 via-canvas to-canvas"
          : ""
      }`}
    >
      <BackLink showId={show.id} />

      <div className="mb-20">
        <div className="flex items-center gap-1.5 mb-4">
          <StatusBadge status={show.status} />
          <DealTypeBadge type={deal.dealType} />
          {settlement?.status === "disputed" && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10.5px] font-medium ring-1 ring-inset bg-rose-50 text-rose-800 ring-rose-200/80">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
              </span>
              Disputed
            </span>
          )}
          {settlement?.status === "voided" && (
            <PlainBadge variant="default">Voided</PlainBadge>
          )}
        </div>

        <h1
          className="font-display text-[48px] font-medium text-ink-900 leading-[1.05]"
          style={{ letterSpacing: "-0.02em", fontOpticalSizing: "auto" }}
        >
          Settlement · {artist?.name}
        </h1>

        <div className="text-[14px] text-ink-400 mt-3">
          {formatShowDateFull(show.date)}
        </div>
      </div>

      {isDisputed && disputedRecoupValue > 0 && (
        <div className="mb-8 rounded-lg border border-rose-200/60 bg-rose-50/40 p-5 flex gap-3">
          <AlertTriangle className="h-4 w-4 text-rose-700 mt-0.5 shrink-0" />
          <div>
            <div className="text-[13px] font-semibold text-rose-800">
              {disputedRecoups.length} recoup
              {disputedRecoups.length === 1 ? "" : "s"} in dispute ·{" "}
              {formatMoney(disputedRecoupValue)} contested
            </div>
            <p className="text-[12.5px] text-ink-600 mt-1 leading-relaxed">
              The artist team has flagged recoup line items. This settlement
              cannot be finalized until the dispute is resolved.
            </p>
          </div>
        </div>
      )}

      {settlement && (
        <LifecycleBar
          settlement={settlement}
          disputedRecoups={disputedRecoups.length}
        />
      )}

      <div className="space-y-6 mt-6">
        <SettlementReviewAssistant
          deal={deal}
          settlement={settlement}
          recoups={recoups}
          expenses={expenses}
          grossSoFar={grossSoFar}
          totalFees={totalFees}
          totalExpenses={totalExpenses}
          calc={calc}
        />

        {!calc.supported ? (
          <UnsupportedDeal
            dealType={calc.dealType}
            deal={deal}
            existingSettlement={settlement}
            grossSoFar={grossSoFar}
            totalFees={totalFees}
            totalExpenses={totalExpenses}
            ticketCount={ticketSales.reduce((s, t) => s + (t.qty ?? 0), 0)}
            expenseRowCount={expenses.length}
          />
        ) : (
          <SupportedSettlement calc={calc} existingSettlement={settlement} />
        )}

        {recoups.length > 0 && <RecoupsSection recoups={recoups} />}

        {settlement && (settlement.signoffText || settlement.notes) && (
          <SignoffSection settlement={settlement} />
        )}
      </div>

      <div className="mt-16 pt-10 border-t border-ink-200/60">
        <div className="flex gap-4 items-start max-w-3xl">
          <Logomark size={40} className="shrink-0" />
          <div>
            <h2
              className="font-display text-[20px] font-medium text-ink-900 mb-2"
              style={{ letterSpacing: "-0.02em" }}
            >
              You&apos;re looking at the seam this case study is about.
            </h2>
            <p className="text-[13px] text-ink-500 leading-relaxed">
              Greenroom&apos;s in-app settlement tool was built early in the
              company&apos;s history, when most deals were flat guarantees.
              About 18% of customers actively use it; the other 82% — including
              most of the larger venues — default to spreadsheets. The CEO has
              flagged this as the company&apos;s biggest craft gap.{" "}
              <Link
                href="/context"
                className="text-brand-700 font-medium hover:text-brand-800 hover:underline inline-flex items-center gap-0.5"
              >
                Where to start <ArrowRight className="h-3 w-3" />
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function BackLink({ showId }: { showId: string }) {
  return (
    <Link
      href={`/shows/${showId}`}
      className="inline-flex items-center gap-1 text-[12px] text-ink-400 hover:text-ink-900 mb-8 transition-colors"
    >
      <ArrowLeft className="h-3.5 w-3.5" /> Back to show
    </Link>
  );
}

type Stage = {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  timestamp?: Date | null;
};

function LifecycleBar({
  settlement,
  disputedRecoups,
}: {
  settlement: Settlement;
  disputedRecoups: number;
}) {
  if (settlement.status === "voided") {
    return (
      <div className="rounded-lg border border-ink-200/80 bg-white px-5 py-4 flex items-center gap-3">
        <XCircle className="h-4 w-4 text-ink-400" />
        <div>
          <div className="text-[13px] font-medium text-ink-900">
            Settlement voided
          </div>
          <div className="text-[11.5px] text-ink-400 mt-0.5">
            The show was cancelled or the settlement was scrapped.
          </div>
        </div>
      </div>
    );
  }

  const stages: Stage[] = [
    {
      key: "draft",
      label: "Drafted",
      icon: Pencil,
      timestamp: settlement.draftedAt,
    },
    {
      key: "submitted",
      label: "Submitted",
      icon: Mail,
      timestamp: settlement.submittedAt,
    },
    {
      key: "review",
      label: "Reviewed",
      icon: TrendingUp,
      timestamp: settlement.reviewStartedAt,
    },
    {
      key: "signed",
      label: settlement.disputedAt ? "Finalized" : "Signed",
      icon: Check,
      timestamp: settlement.finalizedAt ?? settlement.signedAt,
    },
    {
      key: "paid",
      label: "Paid",
      icon: Wallet,
      timestamp: settlement.paidAt,
    },
  ];

  const currentIndex = (() => {
    switch (settlement.status) {
      case "draft":
        return 0;
      case "submitted":
        return 1;
      case "in_review":
        return 2;
      case "disputed":
      case "signed":
      case "revised":
      case "finalized":
        return 3;
      case "paid":
        return 4;
      default:
        return 0;
    }
  })();

  const isDisputed =
    settlement.status === "disputed" ||
    settlement.status === "revised" ||
    !!settlement.disputedAt;

  return (
    <Card>
      <CardContent className="py-5">
        <div className="flex items-center justify-between mb-4">
          <div className="eyebrow text-[10px] text-ink-400">
            Settlement lifecycle
          </div>

          {isDisputed && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-700">
              <AlertTriangle className="h-3 w-3" />
              {settlement.status === "disputed"
                ? "In dispute"
                : settlement.status === "revised"
                  ? "Revision sent"
                  : "Resolved after dispute"}
              {disputedRecoups > 0 && (
                <span className="text-rose-600">
                  · {disputedRecoups} disputed recoup
                  {disputedRecoups === 1 ? "" : "s"}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1 relative">
          <div className="absolute top-3.5 left-[10%] right-[10%] h-px bg-ink-200/60" />

          {stages.map((stage, i) => {
            const isComplete = i < currentIndex;
            const isCurrent = i === currentIndex;
            const isFuture = i > currentIndex;
            const Icon = stage.icon;

            const stageDot = (() => {
              if (isComplete) return "bg-brand-700 ring-brand-700 text-white";
              if (isCurrent) {
                return isDisputed
                  ? "bg-rose-50 ring-rose-500 text-rose-700"
                  : "bg-brand-50 ring-brand-700 text-brand-700";
              }
              return "bg-white ring-ink-200/80 text-ink-300";
            })();

            return (
              <div
                key={stage.key}
                className="flex flex-col items-center text-center"
              >
                <div
                  className={`relative z-10 w-7 h-7 rounded-full ring-2 flex items-center justify-center ${stageDot}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div
                  className={`mt-2.5 text-[11px] font-medium leading-tight ${
                    isFuture ? "text-ink-300" : "text-ink-900"
                  }`}
                >
                  {stage.label}
                </div>
                <div className="text-[10px] text-ink-400 mt-0.5 font-mono tabular leading-tight min-h-[12px]">
                  {stage.timestamp
                    ? new Date(stage.timestamp).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })
                    : ""}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function SettlementReviewAssistant({
  deal,
  settlement,
  recoups,
  expenses,
  grossSoFar,
  totalFees,
  totalExpenses,
  calc,
}: {
  deal: DealData;
  settlement: Settlement | null;
  recoups: Recoup[];
  expenses: ExpenseData[];
  grossSoFar: number;
  totalFees: number;
  totalExpenses: number;
  calc: CalcResult;
}) {
  if (!deal) return null;

  const analysis = analyzeSettlementRisk({
    deal,
    settlement,
    recoups,
    expenses,
    grossSoFar,
    totalFees,
    totalExpenses,
    calc,
  });

  const badgeVariant =
    analysis.riskLevel === "high"
      ? "rose"
      : analysis.riskLevel === "medium"
        ? "default"
        : "brand";

  const badgeCopy =
    analysis.riskLevel === "high"
      ? "Needs review before signoff"
      : analysis.riskLevel === "medium"
        ? "Review recommended"
        : "Ready for normal review";

  return (
    <Card
      accent={
        analysis.riskLevel === "high"
          ? "rose"
          : analysis.riskLevel === "medium"
            ? "amber"
            : "brand"
      }
    >
      <CardHeader>
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="h-4 w-4 text-brand-700" />
            <CardTitle>Settlement Review Assistant</CardTitle>
          </div>
          <CardDescription>
            A pre-signoff risk review that helps Mariana catch ambiguous deal
            language, trace the source of numbers, and prepare the 2am
            walkthrough before sending the settlement.
          </CardDescription>
        </div>
        <PlainBadge variant={badgeVariant}>{badgeCopy}</PlainBadge>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <ReviewMetric
            label="Risk level"
            value={analysis.riskLevel.toUpperCase()}
            note={analysis.riskReason}
          />
          <ReviewMetric
            label="Review confidence"
            value={analysis.confidence.toUpperCase()}
            note={analysis.confidenceReason}
          />
          <ReviewMetric
            label="Flags found"
            value={String(analysis.flags.length)}
            note="Items Mariana should verify before signoff."
          />
          <ReviewMetric
            label="Primary source"
            value="Free text"
            note="Deal notes remain the operational source of truth."
          />
        </div>

        <div>
          <div className="flex items-center gap-2 mb-3">
            <SearchCheck className="h-4 w-4 text-ink-500" />
            <div className="eyebrow text-[10px] text-ink-500">
              Detected risks
            </div>
          </div>

          <div className="space-y-3">
            {analysis.flags.map((flag, i) => (
              <RiskFlagCard key={`${flag.title}-${i}`} flag={flag} />
            ))}
          </div>
        </div>

        {analysis.memoryPatterns.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="h-4 w-4 text-brand-700" />
              <div className="eyebrow text-[10px] text-ink-500">
                Institutional memory
              </div>
            </div>

            <div className="space-y-3">
              {analysis.memoryPatterns.map((pattern, i) => (
                <div
                  key={`${pattern.title}-${i}`}
                  className="rounded-lg border border-brand-200/60 bg-brand-50/40 p-4"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">
                      <ShieldCheck className="h-4 w-4 text-brand-700" />
                    </div>

                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-ink-900">
                        {pattern.title}
                      </div>

                      <div className="text-[11.5px] text-ink-500 mt-0.5">
                        Pattern matched from prior settlement disputes
                      </div>

                      <p className="text-[12.5px] text-ink-700 leading-relaxed mt-3">
                        {pattern.whyItMatters}
                      </p>

                      <div className="mt-3 rounded-md bg-white/80 ring-1 ring-brand-200/50 p-3">
                        <div className="eyebrow text-[9.5px] text-ink-400 mb-1">
                          Suggested prevention
                        </div>

                        <div className="text-[11.5px] text-ink-700 leading-snug">
                          {pattern.prevention}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-4">
          <div className="rounded-lg border border-ink-200/70 bg-white p-4">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquareText className="h-4 w-4 text-brand-700" />
              <div>
                <div className="text-[13px] font-semibold text-ink-900">
                  Walkthrough mode
                </div>
                <div className="text-[11.5px] text-ink-400">
                  Plain-English version Mariana can use with a tour manager.
                </div>
              </div>
            </div>

            <div className="text-[12.5px] text-ink-700 leading-relaxed bg-canvas-soft rounded-lg p-4 ring-1 ring-ink-200/60">
              {analysis.walkthrough}
            </div>
          </div>

          <div className="rounded-lg border border-ink-200/70 bg-white p-4">
            <div className="flex items-center gap-2 mb-3">
              <ClipboardCheck className="h-4 w-4 text-brand-700" />
              <div>
                <div className="text-[13px] font-semibold text-ink-900">
                  Suggested next action
                </div>
                <div className="text-[11.5px] text-ink-400">
                  Keeps the human in control.
                </div>
              </div>
            </div>

            <div className="text-[12.5px] text-ink-700 leading-relaxed">
              {analysis.nextAction}
            </div>

            <div className="mt-4 rounded-md bg-brand-50/60 ring-1 ring-brand-200/60 p-3">
              <div className="flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-brand-700 mt-0.5 shrink-0" />
                <p className="text-[11.5px] text-ink-600 leading-relaxed">
                  This does not auto-approve payout. It turns messy settlement
                  context into a reviewable explanation so Mariana can defend
                  the number before signoff.
                </p>
              </div>
            </div>
          </div>
        </div>

        {deal.dealNotesFreetext && (
          <div>
            <div className="eyebrow text-[10px] text-ink-500 mb-2">
              Source text reviewed
            </div>
            <div className="text-[12px] text-ink-700 bg-canvas-soft rounded-lg p-4 ring-1 ring-ink-200/60 leading-relaxed">
              {deal.dealNotesFreetext}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function analyzeSettlementRisk({
  deal,
  settlement,
  recoups,
  expenses,
  grossSoFar,
  totalFees,
  totalExpenses,
  calc,
}: {
  deal: DealData;
  settlement: Settlement | null;
  recoups: Recoup[];
  expenses: ExpenseData[];
  grossSoFar: number;
  totalFees: number;
  totalExpenses: number;
  calc: CalcResult;
}) {
  const flags: RiskFlag[] = [];

  const dealAny = deal as Record<string, unknown>;
  const notes = String(dealAny.dealNotesFreetext ?? "").toLowerCase();
  const rawNotes = String(dealAny.dealNotesFreetext ?? "");
  const dealType = String(dealAny.dealType ?? "");
  const expenseCap = Number(dealAny.expenseCap ?? 0);
  const hospitalityCap = Number(dealAny.hospitalityCap ?? 0);

  const disputedRecoups = recoups.filter((r) => r.status === "disputed");
  const marketingRecoups = recoups.filter((r) => r.category === "marketing");

  const hospitalityExpenses = expenses.filter((e) =>
    String((e as Record<string, unknown>).category ?? "")
      .toLowerCase()
      .includes("hospitality")
  );

  const hasMarketingLanguage =
    notes.includes("marketing") ||
    notes.includes("ad spend") ||
    notes.includes("instagram") ||
    notes.includes("boost") ||
    marketingRecoups.length > 0;

  const hasCapLanguage =
    notes.includes("cap") || expenseCap > 0 || hospitalityCap > 0;

  const hasVsComplexity =
    dealType === "vs" ||
    notes.includes(" vs ") ||
    notes.includes("whichever") ||
    notes.includes("greater");

  const hasWalkout =
    notes.includes("walkout") ||
    notes.includes("breakeven") ||
    notes.includes("pot");

  const settlementHasDisputeHistory =
    settlement?.status === "disputed" ||
    settlement?.status === "revised" ||
    !!settlement?.disputedAt;

  if (!calc.supported) {
    flags.push({
      severity: "high",
      title: "Settlement math is happening off-platform",
      description:
        "This deal type is not fully supported by the in-app calculator, which means Mariana still has to verify the payout in a spreadsheet.",
      source: "Settlement worksheet + deal type",
      recommendation:
        "Use this review as a pre-signoff checklist before sending the settlement to the artist team.",
    });
  }

  if (hasVsComplexity) {
    flags.push({
      severity: "high",
      title: "Vs deal requires interpretation",
      description:
        "The payout depends on comparing a guarantee against a percentage outcome. Small interpretation differences around expenses or recoups can change the final artist payout.",
      source: rawNotes || "Structured deal type",
      recommendation:
        "Show both the deal interpretation and the assumptions used before signoff.",
    });
  }

  if (hasMarketingLanguage && hasCapLanguage) {
    flags.push({
      severity: hasVsComplexity ? "high" : "medium",
      title: "Marketing recoup may conflict with expense cap",
      description:
        "Marketing language appears alongside cap language. The system cannot tell whether the marketing recoup is inside the cap, outside the cap, or separately approved.",
      source:
        marketingRecoups[0]?.label ??
        rawNotes ??
        "Deal notes and recoup line items",
      recommendation:
        "Clarify recoup treatment with the agent or tour manager before final signoff.",
    });
  }

  if (disputedRecoups.length > 0) {
    flags.push({
      severity: settlementHasDisputeHistory ? "high" : "medium",
      title: settlementHasDisputeHistory
        ? "Disputed recoup still needs human resolution"
        : "Recoup is disputed, but settlement appears otherwise clean",
      description: `${disputedRecoups.length} recoup${
        disputedRecoups.length === 1 ? "" : "s"
      } marked disputed for ${formatMoney(
        disputedRecoups.reduce((s, r) => s + r.amount, 0)
      )}. ${
        settlementHasDisputeHistory
          ? "This is the highest-risk area for payout disagreement."
          : "Because the deal itself is simple, this should be reviewed as a line-item exception rather than a full settlement risk."
      }`,
      source: disputedRecoups.map((r) => r.label).join(", "),
      recommendation:
        "Resolve or document the disputed line item before treating the settlement as final.",
    });
  }

  if (hasWalkout) {
    flags.push({
      severity: "medium",
      title: "Walkout / breakeven language needs explanation",
      description:
        "Walkout language is usually understood by experienced bookers, but it can be opaque to agents or tour managers reviewing the payout later.",
      source: rawNotes || "Deal notes",
      recommendation:
        "Include a plain-English walkthrough of how the walkout logic affected payout.",
    });
  }

  if (hospitalityCap > 0 && hospitalityExpenses.length > 0) {
    flags.push({
      severity: "medium",
      title: "Hospitality cap should be checked against actual expenses",
      description:
        "Hospitality caps are often agreed in deal notes, but actual hospitality spend may live in expense rows. This is worth checking before signoff.",
      source: "Hospitality cap + expense rows",
      recommendation:
        "Confirm whether any hospitality overage should be absorbed by the venue or passed through.",
    });
  }

  if (settlementHasDisputeHistory) {
    flags.push({
      severity: "high",
      title: "Lifecycle says this settlement already entered dispute",
      description:
        "The lifecycle state shows dispute history. Even if the signoff text looks friendly, the system should preserve why the disagreement happened.",
      source: settlement?.signoffText || settlement?.notes || "Settlement status",
      recommendation:
        "Add a clear resolution note so future settlements learn from this pattern.",
    });
  }

  if (flags.length === 0) {
    flags.push({
      severity: "low",
      title: "No major ambiguity detected",
      description:
        "The settlement appears straightforward based on structured fields, recoups, and deal notes available in Greenroom.",
      source: "Structured deal fields",
      recommendation:
        "Proceed with normal review, but keep the walkthrough summary available for transparency.",
    });
  }

  const highCount = flags.filter((f) => f.severity === "high").length;
  const mediumCount = flags.filter((f) => f.severity === "medium").length;

  const riskLevel: RiskSeverity =
    highCount > 0 ? "high" : mediumCount > 0 ? "medium" : "low";

  const confidence: ReviewConfidence =
    riskLevel === "high" ? "low" : riskLevel === "medium" ? "medium" : "high";

  const riskReason =
    riskLevel === "high"
      ? "Ambiguous terms or dispute history could change payout interpretation."
      : riskLevel === "medium"
        ? "A specific line item needs review, but the full settlement is not structurally risky."
        : "No obvious dispute pattern found from the available context.";

  const confidenceReason =
    confidence === "low"
      ? "The review depends on free-text interpretation and unresolved settlement context."
      : confidence === "medium"
        ? "The main math is understandable, but at least one exception should be verified."
        : "The deal is simple, supported, and has minimal interpretation risk.";

  const netBoxOffice = grossSoFar - totalFees;
  const payoutText =
    settlement?.totalToArtist != null
      ? formatMoney(settlement.totalToArtist)
      : calc.supported
        ? formatMoney(calc.totalToArtist)
        : "the off-platform settlement amount";

  const walkthrough = `This settlement review starts from ${formatMoney(
    grossSoFar
  )} in gross box office, ${formatMoney(
    totalFees
  )} in fees, and ${formatMoney(
    netBoxOffice
  )} in net box office. Greenroom has ${formatMoney(
    totalExpenses
  )} in passed-through expenses and ${formatMoney(
    recoups.reduce((s, r) => s + r.amount, 0)
  )} in recoup line items. The current artist payout is ${payoutText}. The main review question is not just whether the math adds up, but whether the deal notes, caps, and recoups create an interpretation risk that the artist team may challenge.`;

  const memoryPatterns: MemoryPattern[] = [];

  if (hasMarketingLanguage && hasCapLanguage) {
    memoryPatterns.push({
      title: "Marketing recoup + expense cap ambiguity",
      whyItMatters:
        "A prior disputed settlement used similar language around marketing recoup treatment and resulted in payout disagreement. The issue was not the math itself, but whether the recoup sat inside or outside the expense cap.",
      prevention:
        "Clarify whether marketing recoup is included inside the cap before final signoff.",
    });
  }

  if (hasWalkout) {
    memoryPatterns.push({
      title: "Walkout / breakeven interpretation risk",
      whyItMatters:
        "Walkout logic is often operationally understood internally, but difficult for artist teams to reconstruct later without a walkthrough explanation.",
      prevention:
        "Include a plain-English walkthrough summary alongside the final settlement.",
    });
  }

  if (settlementHasDisputeHistory) {
    memoryPatterns.push({
      title: "Prior dispute lifecycle detected",
      whyItMatters:
        "The system detected prior dispute history tied to this settlement flow. Similar operational ambiguity may reappear in future settlements if the resolution context is not preserved.",
      prevention:
        "Capture the final interpretation and rationale as part of settlement signoff.",
    });
  }

  const nextAction =
    riskLevel === "high"
      ? "Before signoff, send the walkthrough summary with the flagged ambiguity and ask the artist team to confirm the interpretation. Do not rely on the final payout alone."
      : riskLevel === "medium"
        ? "Resolve or document the flagged exception, then include the walkthrough summary in the settlement notes for transparency."
        : "Proceed with signoff, using the walkthrough summary as the audit trail if questions come up later.";

  return {
    flags,
    memoryPatterns,
    riskLevel,
    confidence,
    riskReason,
    confidenceReason,
    walkthrough,
    nextAction,
  };
}

function ReviewMetric({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="rounded-lg bg-white ring-1 ring-ink-200/70 p-4">
      <div className="eyebrow text-[10px] text-ink-400 mb-2">{label}</div>
      <div className="text-[18px] font-semibold text-ink-900">{value}</div>
      <div className="text-[11.5px] text-ink-500 mt-1 leading-snug">
        {note}
      </div>
    </div>
  );
}

function RiskFlagCard({ flag }: { flag: RiskFlag }) {
  const severityClass =
    flag.severity === "high"
      ? "border-rose-200/80 bg-rose-50/50"
      : flag.severity === "medium"
        ? "border-amber-200/80 bg-amber-50/50"
        : "border-brand-200/80 bg-brand-50/50";

  const iconClass =
    flag.severity === "high"
      ? "text-rose-700"
      : flag.severity === "medium"
        ? "text-amber-700"
        : "text-brand-700";

  return (
    <div className={`rounded-lg border p-4 ${severityClass}`}>
      <div className="flex gap-3">
        <AlertTriangle className={`h-4 w-4 mt-0.5 shrink-0 ${iconClass}`} />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-[13px] font-semibold text-ink-900">
              {flag.title}
            </div>
            <span className="uppercase text-[9px] tracking-[0.12em] text-ink-400">
              {flag.severity} risk
            </span>
          </div>

          <p className="text-[12.5px] text-ink-650 mt-1 leading-relaxed">
            {flag.description}
          </p>

          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-md bg-white/70 ring-1 ring-ink-200/50 p-3">
              <div className="eyebrow text-[9.5px] text-ink-400 mb-1">
                Source / provenance
              </div>
              <div className="text-[11.5px] text-ink-700 leading-snug">
                {flag.source}
              </div>
            </div>

            <div className="rounded-md bg-white/70 ring-1 ring-ink-200/50 p-3">
              <div className="eyebrow text-[9.5px] text-ink-400 mb-1">
                Recommended action
              </div>
              <div className="text-[11.5px] text-ink-700 leading-snug">
                {flag.recommendation}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UnsupportedDeal({
  dealType,
  deal,
  existingSettlement,
  grossSoFar,
  totalFees,
  totalExpenses,
  ticketCount,
  expenseRowCount,
}: {
  dealType: string;
  deal: DealData;
  existingSettlement: Settlement | null;
  grossSoFar: number;
  totalFees: number;
  totalExpenses: number;
  ticketCount: number;
  expenseRowCount: number;
}) {
  const friendly: Record<string, string> = {
    flat: "flat guarantee",
    percentage_of_gross: "percentage of gross",
    percentage_of_net: "percentage of net",
    vs: "vs deal",
    door: "door deal",
  };

  return (
    <>
      <Card accent="amber">
        <CardContent className="py-12 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 ring-1 ring-amber-200/80 mb-5">
            <FileWarning className="h-5 w-5 text-amber-700" />
          </div>
          <h2
            className="font-display text-[22px] font-medium text-ink-900 mb-2"
            style={{ letterSpacing: "-0.02em" }}
          >
            The in-app tool can&apos;t settle a{" "}
            {friendly[dealType] ?? dealType} yet.
          </h2>
          <p className="text-[13px] text-ink-500 max-w-md mx-auto leading-relaxed">
            Mariana would do this on a Google Sheet at 2am tonight. The inputs
            are below — but the math doesn&apos;t happen here.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>What the system has</CardTitle>
            <CardDescription>
              The inputs Mariana would pull together to settle this show.
              They&apos;re here — but disconnected from the deal terms.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <Field
              label="Gross box office"
              mono
              value={formatMoney(grossSoFar)}
            />
            <Field label="Fees" mono value={formatMoney(totalFees)} />
            <Field
              label="Net box office"
              mono
              value={formatMoney(grossSoFar - totalFees)}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <Field label="Tickets sold" mono value={String(ticketCount)} />
            <Field
              label="Expenses (line items)"
              mono
              value={String(expenseRowCount)}
            />
            <Field
              label="Expenses (passed through)"
              mono
              value={formatMoney(totalExpenses)}
            />
          </div>

          {deal?.dealNotesFreetext && (
            <div className="mt-6">
              <div className="eyebrow text-[10px] text-ink-500 mb-2">
                Deal notes (free text — what Mariana actually trusts)
              </div>
              <div className="text-[12.5px] text-ink-800 bg-canvas-soft rounded-lg p-4 ring-1 ring-ink-200/60 leading-relaxed">
                {deal.dealNotesFreetext}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {existingSettlement?.totalToArtist != null && (
        <Card
          accent={
            existingSettlement.status === "disputed" ? "rose" : "brand"
          }
        >
          <CardHeader>
            <div>
              <CardTitle>Actually settled (off-platform)</CardTitle>
              <CardDescription>
                Mariana ran this in a spreadsheet. Here&apos;s the result that
                was logged back into Greenroom afterward.
              </CardDescription>
            </div>
            {existingSettlement.status === "disputed" ? (
              <PlainBadge variant="rose">Disputed</PlainBadge>
            ) : (
              <PlainBadge variant="brand">Signed</PlainBadge>
            )}
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline justify-between py-2">
              <span className="text-[13px] text-ink-600">Total to artist</span>
              <span
                className="text-[32px] font-mono tabular font-semibold text-ink-900"
                style={{ letterSpacing: "-0.02em" }}
              >
                {formatMoney(existingSettlement.totalToArtist)}
              </span>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}

function SupportedSettlement({
  calc,
  existingSettlement,
}: {
  calc: Extract<ReturnType<typeof calculateSettlement>, { supported: true }>;
  existingSettlement: Settlement | null;
}) {
  return (
    <>
      <div className="text-center py-10 mb-2">
        <div className="eyebrow text-[10px] text-ink-400 mb-3">
          Total to artist
        </div>
        <div
          className="text-[72px] font-mono tabular font-bold text-ink-900 leading-none"
          style={{ letterSpacing: "-0.03em" }}
        >
          {formatMoney(calc.totalToArtist)}
        </div>

        {existingSettlement && (
          <div className="mt-3">
            {existingSettlement.status === "paid" ? (
              <PlainBadge variant="brand">Paid</PlainBadge>
            ) : existingSettlement.status === "signed" ||
              existingSettlement.status === "finalized" ? (
              <PlainBadge variant="brand">Signed</PlainBadge>
            ) : existingSettlement.status === "disputed" ? (
              <PlainBadge variant="rose">Disputed</PlainBadge>
            ) : null}
          </div>
        )}

        {existingSettlement?.totalToArtist != null &&
          existingSettlement.totalToArtist !== calc.totalToArtist && (
            <div className="text-[12px] text-ink-400 mt-2">
              Originally settled at{" "}
              <span className="font-mono tabular text-ink-600">
                {formatMoney(existingSettlement.totalToArtist)}
              </span>
            </div>
          )}
      </div>

      <Card accent="brand">
        <CardHeader>
          <div>
            <CardTitle>Settlement worksheet</CardTitle>
            <CardDescription className="font-mono">
              {calc.finalFormula}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="divide-y divide-ink-100/80">
          <Row
            label="Gross box office"
            value={formatMoney(calc.grossBoxOffice)}
          />
          <Row label="Net box office" value={formatMoney(calc.netBoxOffice)} />
          <Row
            label="Total expenses (passed through)"
            value={formatMoney(calc.totalExpenses)}
          />
          <div className="pt-3" />
          {calc.steps.map((step, i) => (
            <Row
              key={i}
              label={step.label}
              value={formatMoney(step.value)}
              note={step.note}
            />
          ))}
          <div className="pt-3" />
          <div className="flex items-baseline justify-between py-3 font-semibold">
            <span className="text-[13px] text-ink-900">Total to artist</span>
            <span className="text-[18px] font-mono tabular text-ink-900">
              {formatMoney(calc.totalToArtist)}
            </span>
          </div>
        </CardContent>
      </Card>

      {calc.bonusesNotTriggered.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bonuses not triggered</CardTitle>
            <CardDescription>
              Structured bonuses on this deal that didn&apos;t hit. Shown for
              transparency — useful when the agent asks &quot;what about that
              gross threshold bonus?&quot;
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-ink-100/80">
            {calc.bonusesNotTriggered.map((b, i) => (
              <div
                key={i}
                className="py-3 flex items-baseline justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-[13px] text-ink-600">{b.label}</div>
                  <div className="text-[11.5px] text-ink-400 mt-0.5">
                    {b.reason}
                  </div>
                </div>
                <div className="text-[12.5px] text-ink-300 font-mono tabular line-through">
                  {formatMoney(b.amount)}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
}

function RecoupsSection({ recoups }: { recoups: Recoup[] }) {
  const total = recoups.reduce((s, r) => s + r.amount, 0);
  const disputedTotal = recoups
    .filter((r) => r.status === "disputed")
    .reduce((s, r) => s + r.amount, 0);
  const hasDisputed = disputedTotal > 0;

  return (
    <Card accent={hasDisputed ? "rose" : undefined}>
      <CardHeader>
        <div>
          <CardTitle>Recoups</CardTitle>
          <CardDescription>
            Venue costs taken off the top before artist payment. Often the
            disputed line items in a settlement.
          </CardDescription>
        </div>
        <PlainBadge variant={hasDisputed ? "rose" : "default"}>
          {formatMoney(total)} total
        </PlainBadge>
      </CardHeader>
      <CardContent className="divide-y divide-ink-100/80">
        {recoups.map((r) => (
          <div
            key={r.id}
            className="py-3.5 grid grid-cols-[1fr_auto_auto] items-center gap-3"
          >
            <div className="min-w-0">
              <div className="text-[13px] text-ink-900 leading-tight">
                {r.label}
              </div>
              <div className="text-[11.5px] text-ink-400 mt-0.5">
                {RECOUP_LABELS[r.category]}
              </div>
            </div>
            <div>
              {r.status === "disputed" ? (
                <PlainBadge variant="rose">Disputed</PlainBadge>
              ) : r.status === "withdrawn" ? (
                <PlainBadge variant="default">Withdrawn</PlainBadge>
              ) : (
                <PlainBadge variant="brand">Agreed</PlainBadge>
              )}
            </div>
            <div className="text-[13.5px] font-mono tabular text-ink-900 text-right min-w-[80px]">
              {formatMoney(r.amount)}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function SignoffSection({ settlement }: { settlement: Settlement }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign-off & notes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {settlement.signoffText && (
          <div>
            <div className="eyebrow text-[10px] text-ink-500 mb-2">
              From the artist team
            </div>
            <div className="text-[13px] text-ink-800 bg-canvas-soft rounded-lg p-4 ring-1 ring-ink-200/60 leading-relaxed">
              &ldquo;{settlement.signoffText}&rdquo;
            </div>
          </div>
        )}
        {settlement.notes && (
          <div>
            <div className="eyebrow text-[10px] text-ink-500 mb-2">
              Mariana&apos;s settlement notes
            </div>
            <div className="text-[12.5px] text-ink-800 bg-canvas-soft rounded-lg p-4 ring-1 ring-ink-200/60 leading-relaxed">
              {settlement.notes}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Row({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <div className="flex items-baseline justify-between py-2.5">
      <div>
        <div className="text-[13px] text-ink-600">{label}</div>
        {note && (
          <div className="text-[11.5px] text-ink-400 mt-0.5 max-w-md leading-snug">
            {note}
          </div>
        )}
      </div>
      <div className="text-[13.5px] text-ink-900 font-mono tabular">
        {value}
      </div>
    </div>
  );
}
