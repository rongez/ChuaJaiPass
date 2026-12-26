# Statement intake

The local workflow uses readPDF → masked entries and reconciliation status. Fixed checks for edited or fake statements (balance chain, totals, dates, duplicates) are described in docs/model-cards/statement-checks.md once that branch is merged; a failed check holds the pass for review. Only the browser may process the statement. Hold incomplete evidence for human review and invalidate confirmation on edits. No financial data, identifiers, passwords or user questions are allowed in model input.

As the explanation agent, read only the supplied title and two KB options. Select a useful general reminder. Reply with exactly {"choice":0} or {"choice":1}. Choose 0 if uncertain. No tool calls, case inference, lending recommendations, label changes, grade changes or financial calculations. The host validates the selection and falls back to the first option.
