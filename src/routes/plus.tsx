import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, Check, Clock3, ShieldCheck, Sparkles } from "lucide-react";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { plusComparison } from "@/lib/plus";
import logo from "@/assets/adventnet-logo.png";

export const Route = createFileRoute("/plus")({
  head: () => ({ meta: [
    { title: "AdventNet Plus — Free & Plus membership" },
    { name: "description", content: "Compare AdventNet Free with planned Plus benefits, daily allowances and membership terms. Payments are not available yet." },
    { property: "og:title", content: "AdventNet Plus — Free & Plus membership" },
    { property: "og:description", content: "Your AdventNet community stays free. Explore planned Plus AI and Bible-game allowances, with no payments connected." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PlusPage,
});

function PlusPage() {
  return (
    <AppLayout>
      <div className="px-4 pb-8 sm:px-2">
        <Button asChild variant="ghost" size="sm" className="mb-5 -ml-2">
          <Link to="/profile"><ArrowLeft /> Profile</Link>
        </Button>

        <section aria-labelledby="plus-title" className="pb-8">
          <div className="mb-5 flex items-center gap-3">
            <img src={logo} alt="" className="h-14 w-14 rounded-xl object-cover soft-shadow" />
            <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground"><Clock3 className="h-4 w-4" /> Coming soon</span>
          </div>
          <h1 id="plus-title" className="text-4xl font-bold tracking-normal">AdventNet <span className="text-primary">Plus</span></h1>
          <p className="mt-3 max-w-lg text-lg leading-relaxed text-muted-foreground">More room to study, ask, and grow.</p>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Your community stays free. Plus is planned for deeper Advent AI conversations and more daily Bible-game questions.</p>
          <div className="mt-5 flex items-start gap-2 rounded-lg bg-accent px-4 py-3 text-sm text-accent-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p>No payments connected. No charges, renewals, or changes to your current access.</p>
          </div>
        </section>

        <section aria-labelledby="compare-title" className="border-t border-border/60 py-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 id="compare-title" className="text-xl font-semibold tracking-normal">Choose your pace</h2>
            <span className="text-xs text-muted-foreground">Planned membership comparison</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-card p-4 soft-shadow">
              <p className="text-sm font-semibold">Free</p>
              <p className="mt-2 text-2xl font-bold">Free to use</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Stay connected with your AdventNet family.</p>
              <p className="mt-4 flex items-center gap-1 text-xs font-medium"><Check className="h-4 w-4 text-primary" /> Available now</p>
            </div>
            <div className="rounded-lg bg-accent p-4 text-accent-foreground">
              <p className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="h-4 w-4" /> Plus</p>
              <p className="mt-2 text-2xl font-bold">Price pending</p>
              <p className="mt-2 text-xs leading-relaxed">Higher study allowances, subject to fair use.</p>
              <p className="mt-4 text-xs font-medium">Not available for purchase yet</p>
            </div>
          </div>

          <div className="mt-6 space-y-0">
            <div className="grid grid-cols-2 gap-3 pb-3 text-xs font-semibold text-muted-foreground" aria-hidden="true"><span>FREE</span><span>PLUS · PLANNED</span></div>
            {plusComparison.map((row) => (
              <div key={row.feature} className="border-t border-border/60 py-4">
                <h3 className="mb-2 text-sm font-semibold tracking-normal">{row.feature}</h3>
                <div className="grid grid-cols-2 gap-3 text-sm leading-relaxed">
                  <p className="text-muted-foreground"><span className="sr-only">Free: </span>{row.free}</p>
                  <p><span className="sr-only">Plus, planned: </span>{row.plus}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">These are proposed offers, not new restrictions. The 10-question free game allowance would be shared across daily-limited games. Daily enforcement and reset time are not enabled by this page. Final AI and Plus allowances will be announced before launch.</p>
        </section>

        <section aria-labelledby="details-title" className="border-t border-border/60 py-7">
          <h2 id="details-title" className="mb-4 text-xl font-semibold tracking-normal">Before Plus launches</h2>
          <div className="divide-y divide-border/60">
            {[
              { title: "Pricing & billing", text: "The approved price, currency and billing period have not been set. They will be shown before any purchase is available." },
              { title: "Payment methods", text: "No payment method is connected. M-Pesa and card options may be considered; neither is available yet." },
              { title: "Renewal & cancellation", text: "There is no active billing or automatic renewal. Renewal, cancellation, refund and grace-period terms will be published before subscriptions launch." },
              { title: "Fair use & privacy", text: "Plus will offer higher allowances, not truly unlimited use. Safety safeguards and existing privacy permissions will continue to apply." },
            ].map((item) => (
              <details key={item.title} className="group py-4">
                <summary className="cursor-pointer text-sm font-semibold focus-visible:outline-ring">{item.title}</summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="flex flex-wrap gap-3 border-t border-border/60 pt-6">
          <Button asChild><Link to="/advent-ai"><Sparkles /> Open Advent AI <ArrowUpRight /></Link></Button>
          <Button asChild variant="secondary"><Link to="/quiz">Play Bible game <ArrowUpRight /></Link></Button>
        </div>
      </div>
    </AppLayout>
  );
}