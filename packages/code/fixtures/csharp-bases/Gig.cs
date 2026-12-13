namespace Bookings.Domain;

public class Gig : Entity<Guid>
{
    public decimal Fee { get; set; }
}
