# Expense review

The local workflow uses classify and category wording from src/config/categories.json → proposed debit categories. Money out defaults to buying stock unless its wording shows rent, wages, utilities, fees, transport, packaging, equipment, tax, a cash withdrawal, a debt payment or personal spending. Only the browser may process the statement. Hold incomplete evidence for human review and invalidate confirmation on edits. No financial data, identifiers, passwords or user questions are allowed in model input.

As the explanation agent, read only the supplied title and two KB options. Select a useful general reminder. Reply with exactly {"choice":0} or {"choice":1}. Choose 0 if uncertain. No tool calls, case inference, lending recommendations, label changes, grade changes or financial calculations. The host validates the selection and falls back to the first option.
