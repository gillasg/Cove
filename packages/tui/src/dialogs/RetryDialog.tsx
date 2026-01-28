import React, { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";

export type RetryChoice = "retry" | "skip" | "abort";

interface RetryDialogProps {
  toolName: string;
  errorMessage: string;
  attempt: number;
  onChoice: (choice: RetryChoice) => void;
}

export function RetryDialog({ toolName, errorMessage, attempt, onChoice }: RetryDialogProps) {
  const [selected, setSelected] = useState(0);
  const options: { label: string; value: RetryChoice }[] = [
    { label: "Retry", value: "retry" },
    { label: "Skip", value: "skip" },
    { label: "Abort", value: "abort" },
  ];

  useKeyboard((event) => {
    if (event.name === "left") {
      setSelected(prev => Math.max(0, prev - 1));
    } else if (event.name === "right") {
      setSelected(prev => Math.min(options.length - 1, prev + 1));
    } else if (event.name === "return") {
      onChoice(options[selected].value);
    } else if (event.name === "r") {
      onChoice("retry");
    } else if (event.name === "s") {
      onChoice("skip");
    } else if (event.name === "a" || event.name === "escape") {
      onChoice("abort");
    }
  });

  return (
    <box
      flexDirection="column"
      borderStyle="rounded"
      borderColor={theme.error}
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      paddingBottom={1}
    >
      <box marginBottom={1}>
        <text fg={theme.error}><b>Tool Error - Retry?</b></text>
      </box>
      
      <box marginBottom={1}>
        <text fg={theme.textMuted}>Tool: </text>
        <text fg={theme.text}>{toolName}</text>
        <text fg={theme.textMuted}>{` (attempt ${attempt})`}</text>
      </box>
      
      <box marginBottom={1}>
        <text>{errorMessage.slice(0, 200)}</text>
      </box>
      
      <box marginTop={1} gap={2}>
        {options.map((opt, i) => (
          <text
            key={opt.value}
            fg={i === selected ? theme.text : theme.textMuted}
            attributes={i === selected ? TextAttributes.BOLD : TextAttributes.NONE}
          >
            {i === selected ? `[${opt.label}]` : ` ${opt.label} `}
          </text>
        ))}
      </box>
      
      <box marginTop={1}>
        <text fg={theme.textMuted}>
          r=retry, s=skip, a=abort, Left/Right=select, Enter=choose
        </text>
      </box>
    </box>
  );
}
