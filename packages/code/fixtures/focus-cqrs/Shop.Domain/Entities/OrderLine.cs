namespace Shop.Domain.Entities;

public class OrderLine : Entity<int>
{
    public int Quantity { get; set; }
}
