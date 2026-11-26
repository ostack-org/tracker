// Command tm is the task manager's command line and MCP server for agents.
package main

import (
	"os"

	"app/cli"
)

func main() { os.Exit(cli.Execute()) }
