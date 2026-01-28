import React from "react";
import { theme } from "../theme";

export interface HeaderProps {
  title?: string;
  isActive?: boolean;
}

export function Header({ title = "COVE", isActive = false }: HeaderProps) {
  return (
    <box
      flexDirection="row"
      justifyContent="space-between"
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      paddingBottom={1}
      borderStyle="single"
      border={["bottom"]}
      borderColor={theme.primaryDim}
    >
      <text fg={theme.titleAccent}>{title}</text>
      <text fg={theme.titleAccent}>v0.1</text>
    </box>
  );
}
