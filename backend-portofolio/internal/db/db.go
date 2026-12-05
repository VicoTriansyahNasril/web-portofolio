package db

import (
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"backend-portofolio/internal/config"
	"backend-portofolio/internal/core/domain"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var (
	Conn    *gorm.DB
	isReady bool
	mu      sync.RWMutex
)

func IsConnected() bool {
	mu.RLock()
	defer mu.RUnlock()
	return isReady
}

func Init(cfg config.Config) *gorm.DB {
	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=%s TimeZone=Asia/Jakarta",
		cfg.DBHost, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBPort, cfg.DBSSLMode)

	var db *gorm.DB
	var err error

	for {
		db, err = gorm.Open(postgres.New(postgres.Config{
			DSN: dsn,
			// PgBouncer in transaction mode (Neon's "-pooler" endpoints)
			// can't keep prepared statements across transactions
			PreferSimpleProtocol: strings.Contains(cfg.DBHost, "-pooler"),
		}), &gorm.Config{
			// Warn: slow queries and errors only. Info logged every
			// statement with its values (contact messages, emails) and
			// cost I/O on a small instance.
			Logger: logger.New(log.New(os.Stdout, "", log.LstdFlags), logger.Config{
				SlowThreshold:             500 * time.Millisecond,
				LogLevel:                  logger.Warn,
				IgnoreRecordNotFoundError: true,
			}),
			// Map driver errors (e.g. unique violation 23505) to gorm
			// sentinels such as gorm.ErrDuplicatedKey.
			TranslateError: true,
		})

		if err == nil {
			sqlDB, errPing := db.DB()
			if errPing == nil && sqlDB.Ping() == nil {
				sqlDB.SetMaxOpenConns(10)
				sqlDB.SetMaxIdleConns(2)
				sqlDB.SetConnMaxLifetime(30 * time.Minute)
				// close idle connections soon, so a serverless database
				// (Neon) sees no open sessions and can scale to zero
				sqlDB.SetConnMaxIdleTime(2 * time.Minute)

				log.Println("✅ Database connected successfully")

				err = db.AutoMigrate(
					&domain.Project{}, &domain.Profile{}, &domain.SocialLink{},
					&domain.Skill{}, &domain.Experience{}, &domain.Achievement{},
					&domain.PageVisit{}, &domain.Testimonial{},
					&domain.JournalEntry{}, &domain.SiteCopy{}, &domain.ContactMessage{}, &domain.ErrorReport{},
					&domain.RevokedToken{},
				)
				if err != nil {
					log.Printf("⚠️ Migration warning: %v", err)
				}

				mu.Lock()
				Conn = db
				isReady = true
				mu.Unlock()

				return db
			}
		}

		log.Println("⏳ Database not ready, retrying in 2s...")
		time.Sleep(2 * time.Second)
	}
}
