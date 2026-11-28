package handler

import (
	"backend-portofolio/internal/core/domain"
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// respondError maps service/repository errors to HTTP responses:
//   - *domain.ValidationError -> 400 with its human readable message
//   - gorm.ErrRecordNotFound  -> 404 {"error":"not found"}
//   - unique violation        -> 409 {"error":"slug already exists"}
//   - anything else           -> logged, 500 {"error":"internal server error"}
//
// The only unique columns in the schema are slugs, hence the 409 message.
func respondError(c *gin.Context, op string, err error) {
	var ve *domain.ValidationError
	switch {
	case errors.As(err, &ve):
		c.JSON(http.StatusBadRequest, gin.H{"error": ve.Msg})
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(http.StatusConflict, gin.H{"error": "slug already exists"})
	default:
		log.Printf("[%s] %v", op, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
	}
}
