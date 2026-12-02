// Package mcp serves the Model Context Protocol: JSON-RPC 2.0 messages that
// let a coding agent list and call tools, read resources and fetch prompts.
// It speaks the protocol revisions 2024-11-05 to 2025-11-25, which start with
// an initialize request, over stdio or stateless Streamable HTTP, and knows
// nothing of the task manager.
package mcp

import (
	"encoding/json"
	"fmt"
)

// Implementation names a client or server and its version.
type Implementation struct {
	Name    string `json:"name"`
	Version string `json:"version"`
}

// Content is one piece of a tool result or a prompt message.
type Content interface{ isContent() }

// TextContent is plain text.
type TextContent struct{ Text string }

func (TextContent) isContent() {}

func (c TextContent) MarshalJSON() ([]byte, error) {
	return json.Marshal(struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}{"text", c.Text})
}

// Tool describes a tool. Its input schema comes from the handler's argument type.
type Tool struct {
	Name        string
	Description string
}

// CallToolRequest is what a tool handler is told about the call.
type CallToolRequest struct{ Name string }

// CallToolResult is what a tool returns. A tool that failed sets IsError, so the
// agent reads the message and can correct itself.
type CallToolResult struct {
	Content []Content `json:"content"`
	IsError bool      `json:"isError,omitempty"`
}

// ResourceTemplate is a family of readable resources named by a URI pattern
// such as issue://{key}.
type ResourceTemplate struct {
	Name        string
	URITemplate string
	MIMEType    string
	Description string
}

type ReadResourceRequest struct{ Params *ReadResourceParams }

type ReadResourceParams struct {
	URI string `json:"uri"`
}

type ReadResourceResult struct {
	Contents []*ResourceContents `json:"contents"`
}

type ResourceContents struct {
	URI      string `json:"uri"`
	MIMEType string `json:"mimeType,omitempty"`
	Text     string `json:"text"`
}

// Prompt is a reusable message a person can pick in their agent.
type Prompt struct {
	Name        string            `json:"name"`
	Description string            `json:"description,omitempty"`
	Arguments   []*PromptArgument `json:"arguments,omitempty"`
}

type PromptArgument struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Required    bool   `json:"required,omitempty"`
}

type GetPromptRequest struct{ Params *GetPromptParams }

type GetPromptParams struct {
	Name      string            `json:"name"`
	Arguments map[string]string `json:"arguments,omitempty"`
}

type GetPromptResult struct {
	Description string           `json:"description,omitempty"`
	Messages    []*PromptMessage `json:"messages"`
}

type PromptMessage struct {
	Role    string  `json:"role"`
	Content Content `json:"content"`
}

// Error is a JSON-RPC error. Handlers may return one to choose the code.
type Error struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}

func (e *Error) Error() string { return fmt.Sprintf("%s (code %d)", e.Message, e.Code) }

const (
	CodeParseError       = -32700
	CodeInvalidRequest   = -32600
	CodeMethodNotFound   = -32601
	CodeInvalidParams    = -32602
	CodeInternalError    = -32603
	CodeResourceNotFound = -32002
)

// ResourceNotFoundError is the error for a URI nothing answers to.
func ResourceNotFoundError(uri string) error {
	return &Error{Code: CodeResourceNotFound, Message: "Resource not found", Data: map[string]string{"uri": uri}}
}
