using VelocityCRM.Core.WebsiteStudio;

namespace VelocityCRM.Core.AgentWebsite;

public interface IAgentWebsiteRepository
{
    // Config (default payload + URL + GTS agent ID)
    Task<AgentWebsiteConfig?> GetConfigAsync(int idAppUser, string idAgent);

    // Activation
    Task<AgentActivationStatus?> GetActivationStatusAsync(string idAgent);
    Task                         ActivateAsync(int idAppUser, string idAgent, int idWebsite);
    Task                         DeactivateAsync(string idAgent);

    // Homepage templates (keyed by IdAppUser)
    Task<IEnumerable<AgentHomepageTemplate>> GetTemplatesAsync(int idAppUser);
    Task<AgentHomepageTemplate?>             GetTemplateByIdAsync(int idAppUser, int templateId);
    Task<AgentHomepageTemplate?>             GetActiveTemplateAsync(int idAppUser);
    Task<int>                                SaveTemplateAsync(int idAppUser, SaveAgentTemplateRequest req, int? templateId = null);
    Task                                     ActivateTemplateAsync(int idAppUser, int templateId);
    Task                                     DeleteTemplateAsync(int idAppUser, int templateId);

    // Publish
    Task<AgentPublishStatus> GetPublishStatusAsync(int idAppUser);
    Task                     RecordPublishAsync(int idAppUser, string idAgent);

    // Carousel slides
    Task<IEnumerable<CarouselSlide>> GetCarouselSlidesAsync(int idAppUser, string? type);
    Task<CarouselSlide?>             GetCarouselSlideByIdAsync(int idAppUser, Guid slideId);
    Task<Guid>                       CreateCarouselSlideAsync(int idAppUser, SaveSlideRequest req);
    Task                             UpdateCarouselSlideAsync(int idAppUser, Guid slideId, SaveSlideRequest req);
    Task                             ActivateCarouselSlidesAsync(int idAppUser, string? type, bool active);
    Task                             DeleteCarouselSlideAsync(int idAppUser, Guid slideId);
    Task                             ReorderCarouselSlidesAsync(int idAppUser, SlideOrderItem order);

    // Carousel display options
    Task<CarouselDisplayOption?> GetCarouselDisplayOptionAsync(int idAppUser);
    Task                         SaveCarouselDisplayOptionAsync(int idAppUser, CarouselDisplayOption opt);

    // Carousel settings (feed / new-listings flag)
    Task<CarouselSettings?> GetCarouselSettingsAsync(int idAppUser);
    Task                    SetAutoActivateAsync(int idAppUser, bool autoActivate);
    Task                    SetHasNewListingsBeenAddedAsync(int idAppUser, bool hasNew);
}
