// Deep Cove theme palette
// Desaturated dark navy with layered surfaces
import { SyntaxStyle } from "@opentui/core";

export const DeepCove = {
  // Backgrounds - layered surfaces for depth
  bg: "#0a0a0a",              // Near-black - main workspace
  bgSidebar: "#0a0a0a",       // Same as main - sidebars
  bgHeader: "#0a0a0a",        // Slightly lighter - header
  bgCard: "#121B26",          // Lighter surface - code blocks, cards
  bgInput: "#121B26",         // Lighter surface - input areas
  messageUserBg: "#121B26",   // Lighter surface for user messages
  messageAssistantBg: "#0a0f14", // Darker than user, slight navy tint
  bgDiff: "#080c10",          // Dark for diff blocks
  bgSubagent: "#080c10",      // Dark for subagent blocks

  // Primary colors - cyan accent
  primary: "#00d4ff",         // Cyan glow - active/focus
  primaryDim: "#1a3a4a",      // Dim cyan - inactive

  // Secondary
  secondary: "#5A6A7A",       // Steel blue-gray

  // Accent - subtle teal
  accent: "#3a5a5a",          // Very muted teal
  accentActive: "#4a7a7a",    // Slightly brighter for active states
  titleAccent: "#5AC8B8",     // Aqua greenish for title

  // Text - soft silver hierarchy (never pure white)
  textPrimary: "#D1D7DD",     // Soft silver - user input (brightest)
  text: "#D1D7DD",            // Soft silver - main content
  textSecondary: "#8A9AAA",   // Dimmed slate - secondary status
  textTertiary: "#5A6A7A",    // Steel blue-gray - traces/background
  textMuted: "#6A7A8A",       // Muted slate
  textAssistant: "#A0AAB4",   // Lighter slate for Cove messages
  textThinking: "#7A8A9A",    // Medium slate for thinking
  textHeader: "#8A9AAA",      // Dimmed slate - header text

  // Borders - hairline thin, muted steel blue
  border: "#2D3E50",          // Muted steel blue - hairlines
  borderCard: "#2D3E50",      // Muted steel blue - card borders
  borderFocus: "#3D5060",     // Slightly brighter when focused
  borderUser: "#CC5555",      // Brighter red for user messages
  borderAssistant: "#2D3E50", // Steel blue for assistant
  panelSeparator: "#2D3E50",  // Steel blue separator
  inputSeparator: "#2D3E50",  // Steel blue line above input

  // Status - muted, desaturated
  success: "#4A7A6A",         // Muted teal-green
  error: "#8B5A5A",           // Muted dusty red
  warning: "#8A7A5A",         // Muted amber
  info: "#5A7A8A",            // Muted steel blue

  // Subagent
  subagent: "#6A7A8A",        // Muted slate
} as const;

export const theme = DeepCove;

// Syntax highlighting - readable on dark navy background
const syntax = {
  fg: theme.text,
  comment: "#5A6A7A",         // Steel blue-gray
  keyword: "#8A9AAA",         // Dimmed slate
  keywordAlt: "#7A8A9A",      // Slightly different
  string: "#7A9A8A",          // Muted teal-green
  stringEscape: "#9A9A7A",    // Muted yellow-slate
  number: "#9A8A7A",          // Muted warm slate
  type: "#7A8A9A",            // Steel blue
  func: "#8A9A9A",            // Muted cyan-slate
  builtin: "#6A7A8A",         // Muted slate
  constant: "#9A7A7A",        // Muted dusty rose
  variable: theme.text,
  parameter: "#9A9A8A",       // Muted yellow-slate
  property: "#8A8A9A",        // Muted purple-slate
  punctuation: "#4A5A6A",     // Dark steel
  operator: "#6A7A8A",        // Muted slate
  tag: "#8A9AAA",             // Dimmed slate
  attr: "#7A8A8A",            // Muted teal-slate
  regex: "#7A9A8A",           // Muted teal-green
} as const;

export const syntaxStyle = SyntaxStyle.fromTheme([
  { scope: ["default"], style: { foreground: syntax.fg } },

  // Comments / docs
  { scope: ["comment", "comment.block", "comment.line", "doc"], style: { foreground: syntax.comment, italic: true } },

  // Strings
  { scope: ["string", "string.quoted"], style: { foreground: syntax.string } },
  { scope: ["string.escape", "escape"], style: { foreground: syntax.stringEscape, bold: true } },
  { scope: ["regexp"], style: { foreground: syntax.regex } },

  // Keywords / control
  { scope: ["keyword", "keyword.control"], style: { foreground: syntax.keyword, bold: true } },
  { scope: ["keyword.operator"], style: { foreground: syntax.keywordAlt, bold: true } },

  // Functions / calls
  { scope: ["function", "function.call", "method"], style: { foreground: syntax.func } },

  // Types / classes
  { scope: ["type", "type.builtin", "class", "interface", "struct", "enum"], style: { foreground: syntax.type, bold: true } },

  // Values
  { scope: ["number", "constant.numeric", "float", "integer"], style: { foreground: syntax.number } },
  { scope: ["boolean", "constant.builtin", "constant"], style: { foreground: syntax.constant, bold: true } },

  // Identifiers
  { scope: ["variable"], style: { foreground: syntax.variable } },
  { scope: ["variable.parameter", "parameter"], style: { foreground: syntax.parameter } },
  { scope: ["variable.builtin", "builtin"], style: { foreground: syntax.builtin } },
  { scope: ["property", "field", "attribute"], style: { foreground: syntax.property } },

  // Markup / JSX
  { scope: ["tag"], style: { foreground: syntax.tag, bold: true } },
  { scope: ["attribute.name"], style: { foreground: syntax.attr } },

  // Punctuation / operators
  { scope: ["punctuation"], style: { foreground: syntax.punctuation } },
  { scope: ["operator"], style: { foreground: syntax.operator } },
]);

export type Theme = typeof DeepCove;

// Spinner frames for tool call animations
export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
