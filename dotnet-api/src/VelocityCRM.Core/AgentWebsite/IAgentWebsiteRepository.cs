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
}
