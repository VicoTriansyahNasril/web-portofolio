package handler

import (
	"backend-portofolio/internal/core/domain"
	"errors"
	"log"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// respondError maps service/repository errors to HTTP responses:
//   - *domain.ValidationError -> 400 with its human readable message
//   - domain.ErrRateLimited   -> 429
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
	case errors.Is(err, domain.ErrRateLimited):
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Terlalu banyak permintaan. Coba lagi nanti."})
	case errors.Is(err, gorm.ErrRecordNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	case errors.Is(err, gorm.ErrDuplicatedKey):
		c.JSON(http.StatusConflict, gin.H{"error": "slug already exists"})
	default:
		log.Printf("[%s] %v", op, err)
		if serverErrors != nil {
			serverErrors.ReportServer(op, err.Error(), "", c.Request.URL.Path)
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
	}
}

// parseID reads the :id path parameter, answering 400 itself when it is not
// a positive integer.
func parseID(c *gin.Context) (uint, bool) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil || id == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return 0, false
	}
	return uint(id), true
}
