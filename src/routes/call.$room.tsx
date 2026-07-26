import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createCallRoom } from "@/lib/calls.functions";
import { Button } from "@/components/ui/button";
import { PhoneOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/call/$room")({
  head: () => ({ meta: [{ title: "Call — AdventNet" }] }),
  component: CallScreen,
});

function CallScreen() {
  const { room } = Route.useParams();
  const navigate = useNavigate();
  const create = useServerFn(createCallRoom);
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"connecting" | "in-call" | "ended">("connecting");

  useEffect(() => {
    let call: import("@daily-co/daily-js").DailyCall | null = null;
    let mounted = true;
    (async () => {
      try {
        const [{ default: DailyIframe }, { url, token }] = await Promise.all([
          import("@daily-co/daily-js"),
          create({ data: { roomName: room } }),
        ]);
        if (!mounted || !containerRef.current) return;
        call = DailyIframe.createFrame(containerRef.current, {
          iframeStyle: { width: "100%", height: "100%", border: "0", background: "black" },
          showLeaveButton: false,
          showFullscreenButton: true,
        });
        call.on("left-meeting", () => { setStatus("ended"); navigate({ to: "/messages" }); });
        call.on("joined-meeting", () => setStatus("in-call"));
        await call.join({ url, token });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not start call");
        navigate({ to: "/messages" });
      }
    })();
    return () => { mounted = false; call?.destroy(); };
  }, [room, create, navigate]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div ref={containerRef} className="flex-1" />
      {status === "connecting" && (
        <div className="absolute inset-0 grid place-items-center bg-black/80 text-white">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="text-sm">Connecting…</p>
          </div>
        </div>
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pb-[env(safe-area-inset-bottom)]">
        <Button
          variant="destructive"
          size="lg"
          className="rounded-full shadow-2xl"
          onClick={() => navigate({ to: "/messages" })}
        >
          <PhoneOff className="mr-2 h-5 w-5" /> End call
        </Button>
      </div>
    </div>
  );
}
