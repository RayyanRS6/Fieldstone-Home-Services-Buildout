import { MailIcon, MessageSquareIcon } from "lucide-react";
import type { ReactElement } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type OutboundChannel = "sms" | "email";

const OPTIONS = [
  { value: "sms", label: "SMS", hint: "Send as a text message", icon: MessageSquareIcon },
  { value: "email", label: "Email", hint: "Send as an email", icon: MailIcon },
] as const;

export interface ChannelSwitchProps {
  value: OutboundChannel;
  onChange: (channel: OutboundChannel) => void;
  /**
   * icons   icons only (the phone composer)
   * labels  icon + label
   * auto    labels once the surrounding `@container/header` is 36rem wide, icons below
   */
  display?: "icons" | "labels" | "auto";
  className?: string;
}

const LABEL_CLASS = { icons: "sr-only", labels: undefined, auto: "sr-only @xl/header:not-sr-only" } as const;
const ITEM_CLASS = {
  icons: "w-8 px-0 pointer-coarse:w-10",
  labels: undefined,
  auto: "w-8 px-0 pointer-coarse:w-10 @xl/header:w-auto @xl/header:px-[calc(--spacing(2)-1px)]",
} as const;

/** Which channel the next message goes out on. */
export function ChannelSwitch({ value, onChange, display = "labels", className }: ChannelSwitchProps): ReactElement {
  return (
    <SegmentedControl aria-label="Send as" className={className} role="group" size="sm">
      {OPTIONS.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <Tooltip key={option.value}>
            <TooltipTrigger
              render={
                <SegmentedControlItem
                  aria-pressed={active}
                  className={cn(ITEM_CLASS[display])}
                  data-pressed={active ? "" : undefined}
                  data-testid={`inbox-channel-${option.value}`}
                  onClick={() => onChange(option.value)}
                />
              }
            >
              <Icon aria-hidden="true" />
              <span className={LABEL_CLASS[display]}>{option.label}</span>
            </TooltipTrigger>
            <TooltipPopup>{option.hint}</TooltipPopup>
          </Tooltip>
        );
      })}
    </SegmentedControl>
  );
}
