import React from "react";
import { theme } from "../theme";
import { TextAttributes } from "@opentui/core";

export type TodoStatus = "pending" | "in_progress" | "completed" | "cancelled";

export interface TodoItem {
  id: string;
  content: string;
  status: TodoStatus;
  priority?: "low" | "medium" | "high";
}

interface TodoPanelProps {
  todos: TodoItem[];
  isThinking: boolean;
}

function getStatusIcon(status: TodoStatus): string {
  switch (status) {
    case "pending":
      return "o";
    case "in_progress":
      return "~";
    case "completed":
      return "*";
    case "cancelled":
      return "x";
    default:
      return "?";
  }
}

function getStatusColor(status: TodoStatus): string {
  switch (status) {
    case "pending":
      return theme.textMuted;
    case "in_progress":
      return theme.warning;
    case "completed":
      return theme.success;
    case "cancelled":
      return theme.error;
    default:
      return theme.text;
  }
}

export function TodoPanel({ todos, isThinking }: TodoPanelProps) {
  const activeTodos = todos.filter(
    (t) => t.status === "pending" || t.status === "in_progress"
  );

  const displayTodos = todos.slice(0, 5);
  const hasMore = todos.length > 5;

  const shouldShow = activeTodos.length > 0 && isThinking;

  if (!shouldShow) return null;

  return (
    <box
      flexDirection="column"
      borderStyle="single"
      borderColor={theme.border}
      paddingLeft={1}
      paddingRight={1}
      marginLeft={1}
      marginRight={1}
      marginBottom={1}
    >
      <box marginBottom={0}>
        <text fg={theme.primary} attributes={TextAttributes.BOLD}>
          Tasks
        </text>
        <text fg={theme.textMuted}>{` (${activeTodos.length} active)`}</text>
      </box>

      {displayTodos.map((todo) => {
        const isStruck = todo.status === "completed" || todo.status === "cancelled";
        const todoColor = todo.status === "completed"
          ? theme.textMuted
          : todo.status === "in_progress"
          ? theme.text
          : theme.textMuted;
        const todoText = todo.content.length > 60
          ? todo.content.slice(0, 57) + "..."
          : todo.content;

        return (
          <box key={todo.id}>
            <text fg={getStatusColor(todo.status)}>{`${getStatusIcon(todo.status)} `}</text>
            {todo.priority === "high" && (
              <text fg={theme.error} attributes={TextAttributes.BOLD}>
                {"! "}
              </text>
            )}
            <text
              fg={todoColor}
              attributes={isStruck ? TextAttributes.STRIKETHROUGH : TextAttributes.NONE}
            >
              {todoText}
            </text>
          </box>
        );
      })}

      {hasMore && (
        <text fg={theme.textMuted}>{`... and ${todos.length - 5} more`}</text>
      )}
    </box>
  );
}
