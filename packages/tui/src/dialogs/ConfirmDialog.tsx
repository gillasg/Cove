import React, { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";

export type ConfirmChoice = "confirm" | "cancel" | "always";

interface ConfirmDialogProps {
  message: string;
  command?: string;
  onChoice: (choice: ConfirmChoice) => void;
  showAlways?: boolean;
}

export function ConfirmDialog({ message, command, onChoice, showAlways = true }: ConfirmDialogProps) {
  const [selected, setSelected] = useState(0);
  const options: { label: string; value: ConfirmChoice }[] = [
    { label: "Confirm", value: "confirm" },
    { label: "Cancel", value: "cancel" },
  ];
  
  if (showAlways) {
    options.push({ label: "Always Allow", value: "always" });
  }

  useKeyboard((event) => {
    if (event.name === "left") {
      setSelected(prev => Math.max(0, prev - 1));
    } else if (event.name === "right") {
      setSelected(prev => Math.min(options.length - 1, prev + 1));
    } else if (event.name === "return") {
      onChoice(options[selected].value);
    } else if (event.name === "escape" || event.name === "n") {
      onChoice("cancel");
    } else if (event.name === "y") {
      onChoice("confirm");
    } else if (event.name === "a" && showAlways) {
      onChoice("always");
    }
  });

  return (
    <box
      flexDirection="column"
      borderStyle="rounded"
      borderColor={theme.warning}
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      paddingBottom={1}
    >
      <box marginBottom={1}>
        <text fg={theme.warning}><b>Confirmation Required</b></text>
      </box>
      
      <text>{message}</text>
      
      {command && (
        <box marginTop={1}>
          <text fg={theme.textMuted}>Command: </text>
          <text fg={theme.text}>{command}</text>
        </box>
      )}
      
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
          y=confirm, n=cancel{showAlways ? ", a=always" : ""}, Left/Right=select, Enter=choose
        </text>
      </box>
    </box>
  );
}
