namespace VelocityCRM.Core.TestimonialsPress;

public interface ITestimonialsPressRepository
{
    // ── Broker Testimonials ───────────────────────────────────────────────────
    Task<IEnumerable<TestimonialDto>> GetBrokerTestimonialsAsync(Guid orgId);
    Task<Guid>                        CreateBrokerTestimonialAsync(Guid orgId, Guid appUserId, SaveTestimonialRequest req);
    Task                              UpdateBrokerTestimonialAsync(Guid orgId, Guid id, SaveTestimonialRequest req);
    Task                              DeleteBrokerTestimonialAsync(Guid orgId, Guid id);

    // ── Agent Testimonials ────────────────────────────────────────────────────
    Task<IEnumerable<TestimonialDto>> GetAgentTestimonialsAsync(Guid appUserId);
    Task<Guid>                        CreateAgentTestimonialAsync(Guid appUserId, Guid? orgId, SaveTestimonialRequest req);
    Task                              UpdateAgentTestimonialAsync(Guid appUserId, Guid id, SaveTestimonialRequest req);
    Task                              DeleteAgentTestimonialAsync(Guid appUserId, Guid id);

    // ── Broker Press ──────────────────────────────────────────────────────────
    Task<IEnumerable<PressItemDto>>   GetBrokerPressAsync(Guid orgId);
    Task<Guid>                        CreateBrokerPressItemAsync(Guid orgId, Guid appUserId, SavePressItemRequest req);
    Task                              UpdateBrokerPressItemAsync(Guid orgId, Guid id, SavePressItemRequest req);
    Task                              DeleteBrokerPressItemAsync(Guid orgId, Guid id);

    // ── Agent Press ───────────────────────────────────────────────────────────
    Task<IEnumerable<PressItemDto>>   GetAgentPressAsync(Guid appUserId);
    Task<Guid>                        CreateAgentPressItemAsync(Guid appUserId, Guid? orgId, SavePressItemRequest req);
    Task                              UpdateAgentPressItemAsync(Guid appUserId, Guid id, SavePressItemRequest req);
    Task                              DeleteAgentPressItemAsync(Guid appUserId, Guid id);
}
