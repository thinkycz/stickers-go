package feature_test

import (
	"testing"

	"app/tests"
)

func TestGuestStudio(t *testing.T) {
	c := tests.New(t)
	for _, path := range []string{"/", "/studio", "/studio/example", "/templates", "/presets", "/assets", "/trash", "/backup", "/privacy", "/terms", "/help"} {
		c.Get(path).AssertOK().AssertInertia("Studio")
	}
	for _, path := range []string{"/register", "/login", "/dashboard", "/settings", "/forgot-password"} {
		c.Get(path).AssertNotFound()
		c.Post(path, nil).AssertNotFound()
	}
}
