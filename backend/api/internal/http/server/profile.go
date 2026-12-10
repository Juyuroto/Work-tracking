package server

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/Juyuroto/Work-tracking/api/internal/http/oapi"
)

func (s *Server) GetProfile(ctx context.Context, _ oapi.GetProfileRequestObject) (oapi.GetProfileResponseObject, error) {
	data, err := s.store.GetProfile(ctx)
	if err != nil {
		return nil, fail(err, "Profil", "lecture du profil")
	}
	var p oapi.Profile
	if err := json.Unmarshal(data, &p); err != nil {
		return nil, fmt.Errorf("profil stocké illisible: %w", err)
	}
	return oapi.GetProfile200JSONResponse(p), nil
}

func (s *Server) PutProfile(ctx context.Context, req oapi.PutProfileRequestObject) (oapi.PutProfileResponseObject, error) {
	data, err := json.Marshal(req.Body)
	if err != nil {
		return nil, fmt.Errorf("encodage du profil: %w", err)
	}
	if _, err := s.store.UpdateProfile(ctx, data); err != nil {
		return nil, fail(err, "Profil", "mise à jour du profil")
	}
	return oapi.PutProfile200JSONResponse(*req.Body), nil
}
