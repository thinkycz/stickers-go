package tests

import (
	"os"
	"testing"

	"go.laravel.com/laraveltest"

	"app/bootstrap"
	"app/routes"
)

func New(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	return client(t, false, with...)
}

func NewAccounts(t testing.TB, with ...laraveltest.Option) *laraveltest.Client {
	return client(t, true, with...)
}

func client(t testing.TB, accounts bool, with ...laraveltest.Option) *laraveltest.Client {
	with = append([]laraveltest.Option{
		laraveltest.Env(map[string]string{
			"APP_ENV":              "testing",
			"APP_DEBUG":            "true",
			"BCRYPT_ROUNDS":        "4",
			"BROADCAST_CONNECTION": "discard",
			"CACHE_STORE":          "memory",
			"FEATURE_STORE":        "memory",
			"INERTIA_SSR":          "false",
			"MAIL_MAILER":          "log",
			"OTEL_SDK_DISABLED":    "true",
			"QUEUE_CONNECTION":     "sync",
			"SEARCH_ENGINE":        "database",
			"SESSION_DRIVER":       "memory",
			"SMS_SENDER":           "log",
			"WORKFLOW_STORE":       "memory",
		}),
	}, with...)

	opts := bootstrap.Options()
	if accounts {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skip("Starter account suite requires DATABASE_URL")
		}
		opts.Routes.Web = routes.Accounts
		with = append(with, laraveltest.RefreshDatabase)
	}
	return laraveltest.New(t, opts, with...)
}
