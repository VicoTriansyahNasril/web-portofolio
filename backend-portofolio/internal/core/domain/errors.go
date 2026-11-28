package domain

// ValidationError is a client-facing input error. Handlers map it to
// 400 with Msg as the human readable message.
type ValidationError struct {
	Msg string
}

func (e *ValidationError) Error() string { return e.Msg }

func NewValidationError(msg string) error { return &ValidationError{Msg: msg} }
