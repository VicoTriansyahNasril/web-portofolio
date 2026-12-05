package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/config"
	"backend-portofolio/internal/db"
	"backend-portofolio/internal/server"
)

func main() {
	cfg := config.Load()
	warnings, err := cfg.Validate()
	for _, w := range warnings {
		log.Printf("config warning: %s", w)
	}
	if err != nil {
		log.Fatalf("config error: %v", err)
	}

	dbConn := db.Init(cfg)

	cache.Init(cfg)

	if err := os.MkdirAll("storage/uploads", 0o755); err != nil {
		log.Fatalf("create upload dir error: %v", err)
	}

	r := server.SetupRouter(&cfg, dbConn)

	srv := &http.Server{
		Addr:    ":" + cfg.AppPort,
		Handler: r,
		// bound how long a client may take to send headers/body, so slow
		// connections (slowloris) can't pile up. Websockets set their own
		// deadlines after the upgrade.
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("Server listening on %s", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()

	<-ctx.Done()
	stop()
	// the host (Render) sends SIGTERM on redeploy: finish in-flight requests
	log.Println("Shutting down...")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown: %v", err)
	}
	if sqlDB, err := dbConn.DB(); err == nil {
		_ = sqlDB.Close()
	}
	log.Println("Server stopped")
}
