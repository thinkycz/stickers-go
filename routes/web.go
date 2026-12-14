package routes

import (
	"net/http"

	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/studio"
)

func Web(route *routing.Router, _ *config.Config) {
	for _, path := range []string{"/", "/studio", "/studio/{id}", "/templates", "/presets", "/assets", "/trash", "/backup", "/privacy", "/terms", "/help"} {
		route.Get(path, studio.Show)
	}
	route.Fallback(func(*web.Request) *web.Response { return web.Abort(http.StatusNotFound) })
}
